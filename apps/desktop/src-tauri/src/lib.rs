use std::collections::{HashSet, VecDeque};
use std::path::Path;
use std::process::Command as StdCommand;
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};
use std::time::Duration;

use futures_util::StreamExt;
use serde::Deserialize;
use serde_json::{json, Value};
use tauri::{
    image::Image,
    menu::{Menu, MenuItem, PredefinedMenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    AppHandle, Emitter, Manager, RunEvent, State, WindowEvent,
};
use tauri_plugin_shell::{
    process::{CommandChild, CommandEvent},
    ShellExt,
};
use tokio::sync::{mpsc, Notify, RwLock};
use tokio_tungstenite::connect_async;
use uuid::Uuid;

#[derive(Default)]
struct CoreRuntime {
    port: Option<u16>,
    token: Option<String>,
    child: Option<CommandChild>,
}

struct AppState {
    admin_token: String,
    http: reqwest::Client,
    runtime: Arc<RwLock<CoreRuntime>>,
    ws_notify: Arc<Notify>,
    is_quitting: AtomicBool,
    hide_on_close: AtomicBool,
}

#[derive(Debug, Deserialize)]
struct CoreReadyPayload {
    port: u16,
    token: String,
}

#[derive(Debug, Clone)]
enum PasteJob {
    CopyOnly {
        file_path: String,
        filename: String,
    },
    Inject {
        file_path: String,
        filename: String,
        agent_id: String,
        session_id: String,
        session_title: String,
        skip_switch: bool,
        restore_clipboard: bool,
        auto_submit: bool,
    },
    InjectChat {
        task_id: String,
        agent_id: String,
        session_id: String,
        session_title: String,
        image_paths: Vec<String>,
        prompt: String,
    },
}

fn toggle_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        if window.is_visible().unwrap_or(false) {
            let _ = window.hide();
        } else {
            let _ = window.unminimize();
            let _ = window.show();
            let _ = window.set_focus();
        }
    }
}

fn show_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

async fn wait_for_core(state: &AppState) -> Result<(u16, String), String> {
    for _ in 0..200 {
        {
            let guard = state.runtime.read().await;
            if let (Some(port), Some(token)) = (guard.port, guard.token.clone()) {
                return Ok((port, token));
            }
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    Err("Aeye Core sidecar did not become ready in time".to_string())
}

async fn fetch_json_internal(
    state: &AppState,
    method: reqwest::Method,
    path: &str,
    body: Option<Value>,
) -> Result<Value, String> {
    let (port, _) = wait_for_core(state).await?;
    let url = format!("http://127.0.0.1:{port}{path}");
    let mut req = state
        .http
        .request(method, &url)
        .header("x-aeye-admin-token", &state.admin_token);
    if let Some(payload) = body {
        req = req.json(&payload);
    }
    let resp = req
        .send()
        .await
        .map_err(|e| format!("Core request failed: {e}"))?;
    let status = resp.status();
    let val: Value = resp
        .json()
        .await
        .map_err(|e| format!("Invalid JSON from Core: {e}"))?;
    if !status.is_success() {
        return Err(format!("Core returned {status}: {val}"));
    }
    Ok(val)
}

async fn request_api(
    state: &AppState,
    method: reqwest::Method,
    path: &str,
) -> Result<Value, String> {
    let (port, token) = wait_for_core(state).await?;
    let url = format!("http://127.0.0.1:{port}{path}");
    let resp = state
        .http
        .request(method, &url)
        .bearer_auth(token)
        .send()
        .await
        .map_err(|e| format!("Core API request failed: {e}"))?;
    let status = resp.status();
    let val: Value = resp
        .json()
        .await
        .map_err(|e| format!("Invalid JSON from Core API: {e}"))?;
    if !status.is_success() {
        return Err(format!("Core API returned {status}: {val}"));
    }
    Ok(val)
}

async fn fetch_json_api(state: &AppState, path: &str) -> Result<Value, String> {
    request_api(state, reqwest::Method::GET, path).await
}

fn open_directory_native(dir_path: &str) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        StdCommand::new("open")
            .arg(dir_path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "windows")]
    {
        StdCommand::new("explorer")
            .arg(dir_path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        StdCommand::new("xdg-open")
            .arg(dir_path)
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(())
}

#[tauri::command]
async fn get_status(state: State<'_, AppState>) -> Result<Value, String> {
    fetch_json_internal(&state, reqwest::Method::GET, "/internal/status", None).await
}

#[tauri::command]
async fn get_agents(state: State<'_, AppState>) -> Result<Value, String> {
    let body = fetch_json_api(&state, "/api/agents").await?;
    Ok(body.get("agents").cloned().unwrap_or_else(|| json!([])))
}

#[tauri::command]
async fn get_inbox(state: State<'_, AppState>) -> Result<Value, String> {
    let body = fetch_json_api(&state, "/api/inbox?limit=200").await?;
    Ok(json!({
        "total": body.get("total").and_then(|v| v.as_u64()).unwrap_or(0),
        "batches": body.get("batches").cloned().unwrap_or_else(|| json!([]))
    }))
}

#[tauri::command]
async fn get_agent_sessions(state: State<'_, AppState>, agent_id: String) -> Result<Value, String> {
    let body = fetch_json_api(&state, &format!("/api/agents/{agent_id}/sessions?limit=20")).await?;
    Ok(body.get("sessions").cloned().unwrap_or_else(|| json!([])))
}

#[tauri::command]
async fn delete_image(state: State<'_, AppState>, id: String) -> Result<bool, String> {
    let body = request_api(&state, reqwest::Method::DELETE, &format!("/api/inbox/{id}")).await?;
    Ok(body.get("deleted").and_then(|v| v.as_bool()).unwrap_or(false))
}

#[tauri::command]
async fn set_port(state: State<'_, AppState>, port: u16) -> Result<Value, String> {
    fetch_json_internal(
        &state,
        reqwest::Method::POST,
        "/internal/set-port",
        Some(json!({ "port": port })),
    )
    .await
}

#[tauri::command]
async fn disconnect_client(state: State<'_, AppState>, id: Option<String>) -> Result<Value, String> {
    fetch_json_internal(
        &state,
        reqwest::Method::POST,
        "/internal/disconnect-client",
        Some(json!({ "id": id })),
    )
    .await
}

#[cfg(target_os = "macos")]
fn launch_agent_path() -> Option<std::path::PathBuf> {
    std::env::var_os("HOME").map(|home| {
        Path::new(&home)
            .join("Library")
            .join("LaunchAgents")
            .join("com.aeye.desktop.plist")
    })
}

#[tauri::command]
fn get_autostart() -> bool {
    #[cfg(target_os = "macos")]
    {
        launch_agent_path().is_some_and(|p| p.exists())
    }
    #[cfg(not(target_os = "macos"))]
    {
        false
    }
}

#[tauri::command]
fn set_autostart(enabled: bool) -> Result<bool, String> {
    #[cfg(target_os = "macos")]
    {
        let Some(plist_path) = launch_agent_path() else {
            return Err("无法定位 LaunchAgents 目录".to_string());
        };
        if enabled {
            if let Some(parent) = plist_path.parent() {
                std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
            }
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let exe_str = exe.to_string_lossy();
            let plist = format!(
                r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>com.aeye.desktop</string>
  <key>ProgramArguments</key>
  <array>
    <string>{exe_str}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
"#
            );
            std::fs::write(&plist_path, plist).map_err(|e| e.to_string())?;
            Ok(true)
        } else {
            if plist_path.exists() {
                std::fs::remove_file(&plist_path).map_err(|e| e.to_string())?;
            }
            Ok(false)
        }
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = enabled;
        Ok(false)
    }
}

#[tauri::command]
fn get_hide_on_close(state: State<'_, AppState>) -> bool {
    state.hide_on_close.load(Ordering::SeqCst)
}

#[tauri::command]
fn set_hide_on_close(state: State<'_, AppState>, enabled: bool) -> bool {
    state.hide_on_close.store(enabled, Ordering::SeqCst);
    enabled
}

#[tauri::command]
fn quit_app(app: AppHandle, state: State<'_, AppState>) {
    state.is_quitting.store(true, Ordering::SeqCst);
    kill_sidecar_sync(&app);
    app.exit(0);
}

#[tauri::command]
async fn get_tasks(state: State<'_, AppState>) -> Result<Value, String> {
    let body = fetch_json_api(&state, "/api/tasks").await?;
    Ok(body.get("tasks").cloned().unwrap_or_else(|| json!([])))
}

#[tauri::command]
async fn rotate_token(state: State<'_, AppState>) -> Result<Value, String> {
    let snap =
        fetch_json_internal(&state, reqwest::Method::POST, "/internal/rotate-token", None).await?;
    if let Some(new_token) = snap.get("token").and_then(|v| v.as_str()) {
        let mut guard = state.runtime.write().await;
        guard.token = Some(new_token.to_string());
    }
    state.ws_notify.notify_one();
    Ok(snap)
}

#[tauri::command]
async fn set_inbox_dir(state: State<'_, AppState>, inbox_dir: String) -> Result<Value, String> {
    fetch_json_internal(
        &state,
        reqwest::Method::POST,
        "/internal/inbox-dir",
        Some(json!({ "inboxDir": inbox_dir })),
    )
    .await
}

#[tauri::command]
async fn open_inbox_dir(state: State<'_, AppState>) -> Result<bool, String> {
    let snap = fetch_json_internal(&state, reqwest::Method::GET, "/internal/status", None).await?;
    if let Some(dir) = snap.get("inboxDir").and_then(|v| v.as_str()) {
        open_directory_native(dir)?;
    }
    Ok(true)
}

#[tauri::command]
async fn reveal_file(file_path: String) -> Result<bool, String> {
    let trimmed = file_path.trim();
    if trimmed.is_empty() {
        return Ok(false);
    }
    #[cfg(target_os = "macos")]
    {
        StdCommand::new("open")
            .args(["-R", trimmed])
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(target_os = "windows")]
    {
        StdCommand::new("explorer")
            .arg(format!("/select,{trimmed}"))
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    #[cfg(all(unix, not(target_os = "macos")))]
    {
        if let Some(parent) = Path::new(trimmed).parent() {
            StdCommand::new("xdg-open")
                .arg(parent)
                .spawn()
                .map_err(|e| e.to_string())?;
        }
    }
    Ok(true)
}

#[tauri::command]
async fn copy_text(text: String) -> Result<bool, String> {
    let mut clipboard = arboard::Clipboard::new().map_err(|e| e.to_string())?;
    clipboard.set_text(text).map_err(|e| e.to_string())?;
    Ok(true)
}

#[tauri::command]
async fn copy_image(app: AppHandle, file_path: String) -> Result<bool, String> {
    let trimmed = file_path.trim().to_string();
    if trimmed.is_empty() {
        return Ok(false);
    }
    let resolved = Path::new(&trimmed)
        .canonicalize()
        .unwrap_or_else(|_| Path::new(&trimmed).to_path_buf());
    let resolved_str = resolved.to_string_lossy().to_string();

    #[cfg(target_os = "macos")]
    {
        let sidecar_ok = run_mac_session_paste(
            &app,
            &["--file", &resolved_str, "--clipboard-only", "1"],
        )
        .await;
        if sidecar_ok.is_some() {
            return Ok(true);
        }
        let escaped = resolved_str.replace('"', "\\\"");
        let is_video = resolved_str.ends_with(".mp4") || resolved_str.ends_with(".mov");
        let script = if is_video {
            format!("set the clipboard to (POSIX file \"{escaped}\")")
        } else {
            format!("set the clipboard to (read (POSIX file \"{escaped}\") as JPEG picture)")
        };
        let status = tokio::task::spawn_blocking(move || {
            StdCommand::new("osascript").args(["-e", &script]).status()
        })
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())?;
        return Ok(status.success());
    }

    #[cfg(not(target_os = "macos"))]
    {
        let _ = (app, resolved_str);
        Ok(false)
    }
}

#[cfg(target_os = "macos")]
extern "C" {
    fn AXIsProcessTrusted() -> bool;
}

#[tauri::command]
fn check_accessibility() -> bool {
    #[cfg(target_os = "macos")]
    {
        unsafe { AXIsProcessTrusted() }
    }
    #[cfg(not(target_os = "macos"))]
    {
        true
    }
}

#[tauri::command]
fn open_accessibility_settings() -> Result<bool, String> {
    #[cfg(target_os = "macos")]
    {
        StdCommand::new("open")
            .arg("x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")
            .spawn()
            .map_err(|e| e.to_string())?;
    }
    Ok(true)
}

#[tauri::command]
async fn get_drag_fallback_icon(app: AppHandle) -> Result<String, String> {
    let icon_path = app
        .path()
        .resolve("icons/32x32.png", tauri::path::BaseDirectory::Resource)
        .map_err(|e| e.to_string())?;
    Ok(icon_path.to_string_lossy().to_string())
}

#[cfg(target_os = "macos")]
async fn run_mac_session_paste(app: &AppHandle, args: &[&str]) -> Option<String> {
    let Ok(cmd) = app.shell().sidecar("mac-session-paste") else {
        return None;
    };
    let arg_vec: Vec<String> = args.iter().map(|s| (*s).to_string()).collect();
    let Ok(output) = cmd.args(arg_vec).output().await else {
        return None;
    };
    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    if !stdout.trim().is_empty() {
        println!("[Aeye] mac-session-paste: {}", stdout.trim());
        if stdout.contains("trusted=false") {
            let _ = app.emit("aeye:accessibility-required", true);
        }
    }
    let stderr = String::from_utf8_lossy(&output.stderr);
    if !stderr.trim().is_empty() {
        eprintln!("[Aeye] mac-session-paste stderr: {}", stderr.trim());
    }
    if output.status.success() {
        Some(stdout)
    } else {
        None
    }
}

async fn report_desktop_inject_result(
    runtime: &Arc<RwLock<CoreRuntime>>,
    http: &reqwest::Client,
    admin_token: &str,
    task_id: &str,
    ok: bool,
    reason: &str,
) {
    let port = {
        let guard = runtime.read().await;
        guard.port
    };
    let Some(port) = port else { return };
    let url = format!("http://127.0.0.1:{port}/internal/desktop-inject-result");
    let _ = http
        .post(&url)
        .header("x-aeye-admin-token", admin_token)
        .json(&serde_json::json!({
            "taskId": task_id,
            "ok": ok,
            "reason": reason,
        }))
        .send()
        .await;
}

async fn run_paste_worker(
    app: AppHandle,
    runtime: Arc<RwLock<CoreRuntime>>,
    http: reqwest::Client,
    admin_token: String,
    mut rx: mpsc::UnboundedReceiver<PasteJob>,
) {
    while let Some(job) = rx.recv().await {
        match job {
            PasteJob::CopyOnly {
                file_path,
                filename,
            } => {
                #[cfg(target_os = "macos")]
                {
                    let ok = run_mac_session_paste(
                        &app,
                        &["--file", &file_path, "--clipboard-only", "1"],
                    )
                    .await
                    .is_some();
                    if !ok {
                        let escaped = file_path.replace('"', "\\\"");
                        let is_video = filename.ends_with(".mp4") || filename.ends_with(".mov");
                        let script = if is_video {
                            format!("set the clipboard to (POSIX file \"{escaped}\")")
                        } else {
                            format!(
                                "set the clipboard to (read (POSIX file \"{escaped}\") as JPEG picture)"
                            )
                        };
                        let _ = tokio::task::spawn_blocking(move || {
                            StdCommand::new("osascript").args(["-e", &script]).status()
                        })
                        .await;
                    }
                }
                #[cfg(not(target_os = "macos"))]
                {
                    let _ = (&app, file_path, filename);
                }
            }
            PasteJob::Inject {
                file_path,
                filename,
                agent_id,
                session_id,
                session_title,
                skip_switch,
                restore_clipboard,
                auto_submit,
            } => {
                #[cfg(target_os = "macos")]
                {
                    let skip_flag = if skip_switch { "1" } else { "0" };
                    let restore_flag = if restore_clipboard { "1" } else { "0" };
                    let submit_flag = if auto_submit { "1" } else { "0" };
                    let ok = run_mac_session_paste(
                        &app,
                        &[
                            "--file",
                            &file_path,
                            "--agent",
                            &agent_id,
                            "--session",
                            &session_id,
                            "--title",
                            &session_title,
                            "--skip-switch",
                            skip_flag,
                            "--restore-clipboard",
                            restore_flag,
                            "--auto-submit",
                            submit_flag,
                        ],
                    )
                    .await
                    .is_some();

                    if !ok {
                        let escaped = file_path.replace('"', "\\\"");
                        let is_video = filename.ends_with(".mp4") || filename.ends_with(".mov");
                        let script = if is_video {
                            format!(
                                "tell application \"System Events\"\n  try\n    set the clipboard to (POSIX file \"{escaped}\")\n  end try\n  if exists (process \"Antigravity\") then\n    set frontmost of process \"Antigravity\" to true\n    delay 0.1\n    keystroke \"v\" using command down\n  end if\nend tell"
                            )
                        } else {
                            format!(
                                "try\n  set the clipboard to (read (POSIX file \"{escaped}\") as JPEG picture)\nend try\ntell application \"System Events\"\n  if exists (process \"Antigravity\") then\n    set frontmost of process \"Antigravity\" to true\n    delay 0.1\n    keystroke \"v\" using command down\n  end if\nend tell"
                            )
                        };
                        let _ = tokio::task::spawn_blocking(move || {
                            StdCommand::new("osascript").args(["-e", &script]).status()
                        })
                        .await;
                    }
                    tokio::time::sleep(Duration::from_millis(140)).await;
                }
                #[cfg(not(target_os = "macos"))]
                {
                    let _ = (
                        &app,
                        file_path,
                        filename,
                        agent_id,
                        session_id,
                        session_title,
                        skip_switch,
                        restore_clipboard,
                        auto_submit,
                    );
                }
            }
            PasteJob::InjectChat {
                task_id,
                agent_id,
                session_id,
                session_title,
                image_paths,
                prompt,
            } => {
                #[cfg(target_os = "macos")]
                {
                    let tmp_dir = std::env::temp_dir();
                    let files_tmp = tmp_dir.join(format!("aeye-files-{task_id}.txt"));
                    let text_tmp = tmp_dir.join(format!("aeye-text-{task_id}.txt"));

                    let has_files = !image_paths.is_empty();
                    let has_text = !prompt.trim().is_empty();
                    if has_files {
                        let _ = std::fs::write(&files_tmp, image_paths.join("\n"));
                    }
                    if has_text {
                        let _ = std::fs::write(&text_tmp, &prompt);
                    }

                    let files_str = files_tmp.to_string_lossy().to_string();
                    let text_str = text_tmp.to_string_lossy().to_string();
                    let mut args: Vec<&str> = vec![
                        "--agent",
                        &agent_id,
                        "--session",
                        &session_id,
                        "--title",
                        &session_title,
                        "--require-app",
                        "1",
                        "--restore-clipboard",
                        "1",
                        "--auto-submit",
                        "1",
                    ];
                    if has_files {
                        args.push("--files-file");
                        args.push(&files_str);
                    }
                    if has_text {
                        args.push("--text-file");
                        args.push(&text_str);
                    }

                    let out_opt = run_mac_session_paste(&app, &args).await;
                    if has_files {
                        let _ = std::fs::remove_file(&files_tmp);
                    }
                    if has_text {
                        let _ = std::fs::remove_file(&text_tmp);
                    }

                    let (ok, reason) = match out_opt {
                        Some(stdout) => {
                            let injected = stdout.contains("injected=1");
                            let reason = stdout
                                .split_whitespace()
                                .find_map(|tok| tok.strip_prefix("reason="))
                                .unwrap_or(if injected { "ok" } else { "inject_failed" })
                                .to_string();
                            (injected, reason)
                        }
                        None => (false, "sidecar_failed".to_string()),
                    };

                    report_desktop_inject_result(
                        &runtime,
                        &http,
                        &admin_token,
                        &task_id,
                        ok,
                        &reason,
                    )
                    .await;
                    tokio::time::sleep(Duration::from_millis(120)).await;
                }
                #[cfg(not(target_os = "macos"))]
                {
                    let _ = (&app, agent_id, session_id, session_title, image_paths, prompt);
                    report_desktop_inject_result(
                        &runtime,
                        &http,
                        &admin_token,
                        &task_id,
                        false,
                        "unsupported_platform",
                    )
                    .await;
                }
            }
        }
    }
}

async fn run_ws_bridge(
    app: AppHandle,
    runtime: Arc<RwLock<CoreRuntime>>,
    ws_notify: Arc<Notify>,
    http: reqwest::Client,
    admin_token: String,
    paste_tx: mpsc::UnboundedSender<PasteJob>,
) {
    let mut switched_batches: HashSet<String> = HashSet::new();
    let mut switched_order: VecDeque<String> = VecDeque::new();

    loop {
        let creds = {
            let guard = runtime.read().await;
            match (guard.port, guard.token.clone()) {
                (Some(p), Some(t)) => Some((p, t)),
                _ => None,
            }
        };

        let Some((port, token)) = creds else {
            ws_notify.notified().await;
            continue;
        };

        let url = format!("ws://127.0.0.1:{port}/ws?token={token}&role=desktop");
        let Ok((mut ws_stream, _)) = connect_async(&url).await else {
            tokio::select! {
                _ = tokio::time::sleep(Duration::from_millis(400)) => {}
                _ = ws_notify.notified() => {}
            }
            continue;
        };

        loop {
            tokio::select! {
                _ = ws_notify.notified() => {
                    break;
                }
                msg = ws_stream.next() => {
                    match msg {
                        Some(Ok(tokio_tungstenite::tungstenite::Message::Text(text))) => {
                            let Ok(evt) = serde_json::from_str::<Value>(&text) else {
                                continue;
                            };
                            let _ = app.emit("aeye:event", &evt);

                            let evt_type = evt.get("type").and_then(|v| v.as_str()).unwrap_or("");
                            let action = evt.get("action").and_then(|v| v.as_str()).unwrap_or("");
                            if evt_type == "inbox.updated" && action == "added" {
                                let Some(image_id) = evt.get("imageId").and_then(|v| v.as_str()) else {
                                    continue;
                                };
                                let mode = evt.get("captureMode").and_then(|v| v.as_str()).unwrap_or("inject_input");
                                let should_paste = mode == "inject_input" || mode == "auto_send";
                                let copy_pref = evt.get("copyToClipboard").and_then(|v| v.as_bool());
                                let should_copy_only = !should_paste && copy_pref == Some(true);

                                if !should_paste && !should_copy_only {
                                    continue;
                                }

                                let img_url = format!("http://127.0.0.1:{port}/internal/image/{image_id}");
                                let Ok(resp) = http
                                    .get(&img_url)
                                    .header("x-aeye-admin-token", &admin_token)
                                    .send()
                                    .await
                                else {
                                    continue;
                                };
                                let Ok(img_json) = resp.json::<Value>().await else {
                                    continue;
                                };
                                let Some(img) = img_json.get("image") else {
                                    continue;
                                };
                                let Some(abs_path) = img.get("absolutePath").and_then(|v| v.as_str()) else {
                                    continue;
                                };
                                if !Path::new(abs_path).exists() {
                                    continue;
                                }
                                let filename = img.get("filename").and_then(|v| v.as_str()).unwrap_or("").to_string();

                                if should_copy_only {
                                    let _ = paste_tx.send(PasteJob::CopyOnly {
                                        file_path: abs_path.to_string(),
                                        filename,
                                    });
                                    continue;
                                }

                                let batch_key = evt
                                    .get("batchId")
                                    .and_then(|v| v.as_str())
                                    .or_else(|| img.get("batchId").and_then(|v| v.as_str()))
                                    .unwrap_or("")
                                    .to_string();
                                let already_switched = !batch_key.is_empty() && switched_batches.contains(&batch_key);
                                if !batch_key.is_empty() && switched_batches.insert(batch_key.clone()) {
                                    switched_order.push_back(batch_key);
                                    if switched_order.len() > 100 {
                                        if let Some(oldest) = switched_order.pop_front() {
                                            switched_batches.remove(&oldest);
                                        }
                                    }
                                }

                                let _ = paste_tx.send(PasteJob::Inject {
                                    file_path: abs_path.to_string(),
                                    filename,
                                    agent_id: evt.get("targetAgentId").and_then(|v| v.as_str()).unwrap_or("antigravity").to_string(),
                                    session_id: evt.get("targetSessionId").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                                    session_title: evt.get("targetSessionTitle").and_then(|v| v.as_str()).unwrap_or("").to_string(),
                                    skip_switch: already_switched,
                                    restore_clipboard: copy_pref == Some(false),
                                    auto_submit: mode == "auto_send" && evt.get("autoSubmit").and_then(|v| v.as_bool()) == Some(true),
                                });
                            } else if evt_type == "desktop.inject" {
                                let Some(task_id) = evt.get("taskId").and_then(|v| v.as_str()) else {
                                    continue;
                                };
                                let agent_id = evt.get("agentId").and_then(|v| v.as_str()).unwrap_or("antigravity").to_string();
                                let session_id = evt.get("sessionId").and_then(|v| v.as_str()).unwrap_or("new").to_string();
                                let session_title = evt.get("sessionTitle").and_then(|v| v.as_str()).unwrap_or("").to_string();
                                let prompt = evt.get("prompt").and_then(|v| v.as_str()).unwrap_or("").to_string();
                                let image_paths = evt
                                    .get("imagePaths")
                                    .and_then(|v| v.as_array())
                                    .map(|arr| {
                                        arr.iter()
                                            .filter_map(|x| x.as_str().map(|s| s.to_string()))
                                            .collect::<Vec<String>>()
                                    })
                                    .unwrap_or_default();

                                let _ = paste_tx.send(PasteJob::InjectChat {
                                    task_id: task_id.to_string(),
                                    agent_id,
                                    session_id,
                                    session_title,
                                    image_paths,
                                    prompt,
                                });
                            }
                        }
                        Some(Ok(_)) => {}
                        Some(Err(_)) | None => {
                            break;
                        }
                    }
                }
            }
        }
        tokio::time::sleep(Duration::from_millis(250)).await;
    }
}

fn spawn_core_sidecar(app: &AppHandle, state: &AppState) -> Result<(), String> {
    let sidecar_cmd = app
        .shell()
        .sidecar("aeye-core")
        .map_err(|e| format!("Failed to locate aeye-core sidecar: {e}"))?
        .envs([
            ("AEYE_ADMIN_TOKEN", state.admin_token.as_str()),
            ("AEYE_SIDECAR", "1"),
        ]);

    let (mut rx, child) = sidecar_cmd
        .spawn()
        .map_err(|e| format!("Failed to spawn aeye-core sidecar: {e}"))?;

    let runtime = state.runtime.clone();
    let ws_notify = state.ws_notify.clone();

    tauri::async_runtime::spawn(async move {
        {
            let mut guard = runtime.write().await;
            guard.child = Some(child);
        }

        let mut stdout_buf = String::new();
        while let Some(event) = rx.recv().await {
            match event {
                CommandEvent::Stdout(bytes) => {
                    let chunk = String::from_utf8_lossy(&bytes);
                    stdout_buf.push_str(&chunk);
                    while let Some(pos) = stdout_buf.find('\n') {
                        let line = stdout_buf[..pos].trim().to_string();
                        stdout_buf.drain(..=pos);
                        if let Some(json_str) = line.strip_prefix("AEYE_CORE_READY ") {
                            if let Ok(ready) = serde_json::from_str::<CoreReadyPayload>(json_str) {
                                println!("[aeye-desktop] core ready on 127.0.0.1:{}", ready.port);
                                let mut guard = runtime.write().await;
                                guard.port = Some(ready.port);
                                guard.token = Some(ready.token);
                                ws_notify.notify_one();
                            }
                        } else if !line.is_empty() {
                            println!("[aeye-core] {line}");
                        }
                    }
                }
                CommandEvent::Stderr(bytes) => {
                    let msg = String::from_utf8_lossy(&bytes);
                    if !msg.trim().is_empty() {
                        eprintln!("[aeye-core stderr] {}", msg.trim());
                    }
                }
                CommandEvent::Terminated(payload) => {
                    eprintln!("[aeye-core] exited with status {:?}", payload.code);
                    break;
                }
                _ => {}
            }
        }
    });

    Ok(())
}

fn kill_sidecar_sync(app: &AppHandle) {
    let state = app.state::<AppState>();
    let runtime = state.runtime.clone();
    tauri::async_runtime::block_on(async move {
        let mut guard = runtime.write().await;
        if let Some(child) = guard.child.take() {
            let _ = child.kill();
        }
    });
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let open_item = MenuItem::with_id(app, "open_app", "打开 Aeye", true, None::<&str>)?;
    let pair_item = MenuItem::with_id(app, "pair_device", "连接设备", true, None::<&str>)?;
    let files_item = MenuItem::with_id(app, "open_files", "打开文件", true, None::<&str>)?;
    let open_inbox_item = MenuItem::with_id(app, "open_inbox", "打开外挂目录", true, None::<&str>)?;
    let settings_item = MenuItem::with_id(app, "open_settings", "设置", true, None::<&str>)?;
    let separator = PredefinedMenuItem::separator(app)?;
    let quit_item = MenuItem::with_id(app, "quit", "退出 Aeye", true, None::<&str>)?;
    let menu = Menu::with_items(
        app,
        &[
            &open_item,
            &pair_item,
            &files_item,
            &open_inbox_item,
            &settings_item,
            &separator,
            &quit_item,
        ],
    )?;

    let tray_icon = Image::from_bytes(include_bytes!("../icons/tray-icon.png"))?;

    let builder = TrayIconBuilder::with_id("aeye-tray")
        .icon(tray_icon)
        .tooltip("Aeye — 局域网视觉中枢")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                toggle_window(tray.app_handle());
            }
        })
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open_app" => {
                show_window(app);
                let _ = app.emit("aeye:navigate", json!({ "page": 0 }));
            }
            "pair_device" => {
                show_window(app);
                let _ = app.emit("aeye:navigate", json!({ "page": 1, "modal": "pair" }));
            }
            "open_files" => {
                show_window(app);
                let _ = app.emit("aeye:navigate", json!({ "page": 3 }));
            }
            "open_settings" => {
                show_window(app);
                let _ = app.emit("aeye:navigate", json!({ "page": 4 }));
            }
            "open_inbox" => {
                let app_handle = app.clone();
                tauri::async_runtime::spawn(async move {
                    let state = app_handle.state::<AppState>();
                    if let Ok(snap) =
                        fetch_json_internal(&state, reqwest::Method::GET, "/internal/status", None)
                            .await
                    {
                        if let Some(dir) = snap.get("inboxDir").and_then(|v| v.as_str()) {
                            let _ = open_directory_native(dir);
                        }
                    }
                });
            }
            "quit" => {
                let state = app.state::<AppState>();
                state.is_quitting.store(true, Ordering::SeqCst);
                kill_sidecar_sync(app);
                app.exit(0);
            }
            _ => {}
        });

    #[cfg(target_os = "macos")]
    let builder = builder.icon_as_template(true);

    builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let admin_token = Uuid::new_v4().simple().to_string();
    let app_state = AppState {
        admin_token: admin_token.clone(),
        http: reqwest::Client::new(),
        runtime: Arc::new(RwLock::new(CoreRuntime::default())),
        ws_notify: Arc::new(Notify::new()),
        is_quitting: AtomicBool::new(false),
        hide_on_close: AtomicBool::new(true),
    };

    let app = tauri::Builder::default()
        .manage(app_state)
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_drag::init())
        .invoke_handler(tauri::generate_handler![
            get_status,
            get_agents,
            get_agent_sessions,
            get_inbox,
            get_tasks,
            delete_image,
            rotate_token,
            set_inbox_dir,
            set_port,
            disconnect_client,
            open_inbox_dir,
            reveal_file,
            copy_text,
            copy_image,
            get_drag_fallback_icon,
            check_accessibility,
            open_accessibility_settings,
            get_autostart,
            set_autostart,
            get_hide_on_close,
            set_hide_on_close,
            quit_app,
        ])
        .setup(|app| {
            setup_tray(app.handle())?;

            let state = app.state::<AppState>();
            spawn_core_sidecar(app.handle(), &state)
                .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;

            let (paste_tx, paste_rx) = mpsc::unbounded_channel();
            tauri::async_runtime::spawn(run_paste_worker(
                app.handle().clone(),
                state.runtime.clone(),
                state.http.clone(),
                state.admin_token.clone(),
                paste_rx,
            ));
            tauri::async_runtime::spawn(run_ws_bridge(
                app.handle().clone(),
                state.runtime.clone(),
                state.ws_notify.clone(),
                state.http.clone(),
                state.admin_token.clone(),
                paste_tx,
            ));

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let state = window.app_handle().state::<AppState>();
                if !state.is_quitting.load(Ordering::SeqCst)
                    && state.hide_on_close.load(Ordering::SeqCst)
                {
                    api.prevent_close();
                    let _ = window.hide();
                } else {
                    state.is_quitting.store(true, Ordering::SeqCst);
                    kill_sidecar_sync(window.app_handle());
                }
            }
        })
        .build(tauri::generate_context!())
        .expect("error while building Aeye Tauri application");

    app.run(|app_handle, event| {
        match event {
            #[cfg(target_os = "macos")]
            RunEvent::Reopen {
                has_visible_windows,
                ..
            } => {
                if !has_visible_windows {
                    show_window(app_handle);
                }
            }
            RunEvent::ExitRequested { .. } => {
                let state = app_handle.state::<AppState>();
                state.is_quitting.store(true, Ordering::SeqCst);
            }
            RunEvent::Exit => {
                kill_sidecar_sync(app_handle);
            }
            _ => {}
        }
    });
}
