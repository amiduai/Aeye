import Cocoa
import ApplicationServices
import Foundation

// Usage:
//   mac-session-paste [--file <path>] [--files-file <path>] [--text-file <path>] --agent <agentId> --session <sessionId|new> --title <sessionTitle> --skip-switch <0|1> --auto-submit <0|1> --restore-clipboard <0|1>

func parseArgs() -> [String: String] {
    var result: [String: String] = [:]
    let args = CommandLine.arguments
    var i = 1
    while i < args.count {
        let key = args[i]
        if key.hasPrefix("--"), i + 1 < args.count {
            result[String(key.dropFirst(2))] = args[i + 1]
            i += 2
        } else {
            i += 1
        }
    }
    return result
}

func attrString(_ el: AXUIElement, _ attr: String) -> String {
    var ref: CFTypeRef?
    guard AXUIElementCopyAttributeValue(el, attr as CFString, &ref) == .success, let val = ref else {
        return ""
    }
    if let s = val as? String { return s }
    if let u = val as? URL { return u.absoluteString }
    return ""
}

func getChildren(_ el: AXUIElement) -> [AXUIElement] {
    var ref: CFTypeRef?
    guard AXUIElementCopyAttributeValue(el, kAXChildrenAttribute as CFString, &ref) == .success,
          let list = ref as? [AXUIElement] else {
        return []
    }
    return list
}

func findFirst(_ root: AXUIElement, maxDepth: Int = 36, match: (AXUIElement, String, String, String, String) -> Bool) -> AXUIElement? {
    func walk(_ el: AXUIElement, _ depth: Int) -> AXUIElement? {
        if depth > maxDepth { return nil }
        let role = attrString(el, kAXRoleAttribute)
        let title = attrString(el, kAXTitleAttribute)
        let desc = attrString(el, kAXDescriptionAttribute)
        let url = (role == "AXLink" || role == "AXWebArea") ? attrString(el, kAXURLAttribute) : ""
        if match(el, role, title, desc, url) {
            return el
        }
        for child in getChildren(el) {
            if let found = walk(child, depth + 1) {
                return found
            }
        }
        return nil
    }
    return walk(root, 0)
}

func getCurrentWebUrl(_ win: AXUIElement) -> String {
    if let webArea = findFirst(win, maxDepth: 16, match: { _, role, _, _, url in
        return role == "AXWebArea" && (url.hasPrefix("https://") || url.hasPrefix("http://"))
    }) {
        return attrString(webArea, kAXURLAttribute)
    }
    return ""
}

func pressElement(_ el: AXUIElement) {
    AXUIElementPerformAction(el, "AXScrollToVisible" as CFString)
    usleep(40_000)
    AXUIElementPerformAction(el, kAXPressAction as CFString)
}

func clickElementCenter(_ el: AXUIElement) {
    var posRef: CFTypeRef?
    var sizeRef: CFTypeRef?
    guard AXUIElementCopyAttributeValue(el, kAXPositionAttribute as CFString, &posRef) == .success,
          AXUIElementCopyAttributeValue(el, kAXSizeAttribute as CFString, &sizeRef) == .success,
          let pVal = posRef, let sVal = sizeRef else {
        return
    }
    var pt = CGPoint.zero
    var sz = CGSize.zero
    AXValueGetValue(pVal as! AXValue, .cgPoint, &pt)
    AXValueGetValue(sVal as! AXValue, .cgSize, &sz)
    guard sz.width > 1 && sz.height > 1 else { return }

    let center = CGPoint(x: pt.x + sz.width / 2.0, y: pt.y + sz.height / 2.0)
    let prevPos = CGEvent(source: nil)?.location
    let src = CGEventSource(stateID: .hidSystemState)
    if let move = CGEvent(mouseEventSource: src, mouseType: .mouseMoved, mouseCursorPosition: center, mouseButton: .left),
       let down = CGEvent(mouseEventSource: src, mouseType: .leftMouseDown, mouseCursorPosition: center, mouseButton: .left),
       let up = CGEvent(mouseEventSource: src, mouseType: .leftMouseUp, mouseCursorPosition: center, mouseButton: .left) {
        move.post(tap: .cghidEventTap)
        usleep(25_000)
        down.post(tap: .cghidEventTap)
        usleep(35_000)
        up.post(tap: .cghidEventTap)
        usleep(25_000)
        if let prev = prevPos,
           let restore = CGEvent(mouseEventSource: src, mouseType: .mouseMoved, mouseCursorPosition: prev, mouseButton: .left) {
            restore.post(tap: .cghidEventTap)
        }
    }
}

func activateLink(_ el: AXUIElement, win: AXUIElement, checkChanged: (String) -> Bool) -> Bool {
    pressElement(el)
    for _ in 0..<8 {
        usleep(50_000)
        if checkChanged(getCurrentWebUrl(win)) {
            usleep(120_000)
            return true
        }
    }
    // Fallback: real mouse click at the link's bounding-box center
    clickElementCenter(el)
    for _ in 0..<12 {
        usleep(50_000)
        if checkChanged(getCurrentWebUrl(win)) {
            usleep(120_000)
            return true
        }
    }
    return false
}

func focusTextArea(_ win: AXUIElement) -> Bool {
    let target = findFirst(win, maxDepth: 40, match: { _, role, _, desc, _ in
        return role == "AXTextArea" && (desc == "Message input" || desc.localizedCaseInsensitiveContains("message"))
    }) ?? findFirst(win, maxDepth: 40, match: { _, role, _, _, _ in
        return role == "AXTextArea"
    })

    guard let input = target else { return false }
    AXUIElementSetAttributeValue(input, kAXFocusedAttribute as CFString, kCFBooleanTrue)
    pressElement(input)
    var focusedRef: CFTypeRef?
    let isFocused =
        AXUIElementCopyAttributeValue(input, kAXFocusedAttribute as CFString, &focusedRef) == .success &&
        (focusedRef as? Bool) == true
    if !isFocused {
        clickElementCenter(input)
    }
    return true
}

func ensureSidebarOpen(_ win: AXUIElement) {
    let hasNewConv = findFirst(win, maxDepth: 24, match: { _, role, title, desc, _ in
        return role == "AXLink" && (desc == "New Conversation" || title == "New Conversation")
    }) != nil
    if hasNewConv { return }

    if let toggle = findFirst(win, maxDepth: 20, match: { _, role, title, desc, _ in
        return role == "AXButton" && (desc == "Toggle Sidebar" || title == "Toggle Sidebar")
    }) {
        pressElement(toggle)
        usleep(220_000)
    }
}

func sendKeystroke(keyCode: CGKeyCode, flags: CGEventFlags = []) {
    let src = CGEventSource(stateID: .hidSystemState)
    if let down = CGEvent(keyboardEventSource: src, virtualKey: keyCode, keyDown: true),
       let up = CGEvent(keyboardEventSource: src, virtualKey: keyCode, keyDown: false) {
        down.flags = flags
        up.flags = flags
        down.post(tap: .cghidEventTap)
        usleep(35_000)
        up.post(tap: .cghidEventTap)
    }
}

func switchAntigravitySession(win: AXUIElement, sessionId: String, sessionTitle: String) -> String {
    if sessionId.isEmpty { return "empty-session" }
    let currentUrl = getCurrentWebUrl(win)

    if sessionId == "new" {
        ensureSidebarOpen(win)
        if let newLink = findFirst(win, maxDepth: 26, match: { _, role, title, desc, _ in
            return role == "AXLink" && (desc == "New Conversation" || title == "New Conversation")
        }) {
            let ok = activateLink(newLink, win: win) { url in !url.contains("/c/") }
            return ok ? "switched-new" : "pressed-new"
        }
        return "new-link-not-found"
    }

    // Already on the target conversation — no switch needed
    if currentUrl.contains("/c/\(sessionId)") {
        return "already-on-session"
    }

    ensureSidebarOpen(win)

    // 1. Direct UUID match in visible sidebar links
    if let convLink = findFirst(win, maxDepth: 30, match: { _, role, _, _, url in
        return role == "AXLink" && url.contains("/c/\(sessionId)")
    }) {
        let ok = activateLink(convLink, win: win) { url in url.contains("/c/\(sessionId)") }
        return ok ? "switched-by-uuid" : "pressed-by-uuid"
    }

    // 2. Fallback: match by session title in visible sidebar links
    let cleanTitle = sessionTitle.trimmingCharacters(in: .whitespacesAndNewlines)
    if !cleanTitle.isEmpty {
        let prefix = String(cleanTitle.prefix(18))
        if let convLink = findFirst(win, maxDepth: 30, match: { _, role, title, desc, url in
            return role == "AXLink" && url.contains("/c/") && (desc.contains(prefix) || title.contains(prefix))
        }) {
            let ok = activateLink(convLink, win: win) { url in url != currentUrl }
            return ok ? "switched-by-title" : "pressed-by-title"
        }
    }

    // 3. Fallback: open Search Conversations modal if the session is in a collapsed project or older
    if !cleanTitle.isEmpty,
       let searchBtn = findFirst(win, maxDepth: 20, match: { _, role, title, desc, _ in
           return role == "AXButton" && (desc == "Search Conversations" || title == "Search Conversations")
       }) {
        pressElement(searchBtn)
        usleep(220_000)

        let pb = NSPasteboard.general
        pb.clearContents()
        pb.setString(String(cleanTitle.prefix(32)), forType: .string)
        sendKeystroke(keyCode: 9, flags: .maskCommand) // Cmd+V into search input
        usleep(350_000)
        sendKeystroke(keyCode: 36, flags: []) // Return to open top result
        for _ in 0..<16 {
            usleep(50_000)
            if getCurrentWebUrl(win) != currentUrl {
                usleep(150_000)
                return "switched-by-search"
            }
        }
        return "search-submitted"
    }
    return "session-not-found"
}

func ensureWorkBuddySidebarOpen(_ win: AXUIElement) {
    let isOpen = findFirst(win, maxDepth: 20, match: { _, role, title, desc, _ in
        return role == "AXButton" && (title == "开始新会话" || desc == "收起侧边栏")
    }) != nil
    if isOpen { return }

    if let toggle = findFirst(win, maxDepth: 20, match: { _, role, title, desc, _ in
        return role == "AXButton" && (desc.contains("展开侧边栏") || title.contains("展开侧边栏") || desc.contains("侧边栏"))
    }) {
        pressElement(toggle)
        usleep(250_000)
    }
}

func findWorkBuddySessionButton(_ win: AXUIElement, _ cleanTitle: String) -> AXUIElement? {
    let prefix = String(cleanTitle.prefix(20))
    // 1. Exact or prefix match on sidebar session button title
    if let exact = findFirst(win, maxDepth: 22, match: { _, role, title, _, _ in
        guard role == "AXButton", !title.isEmpty, title != "开始新会话", !title.hasPrefix("查看更多") else {
            return false
        }
        return title == cleanTitle || title.hasPrefix(cleanTitle + " ") || title.hasPrefix(prefix)
    }) {
        return exact
    }
    // 2. Substring match fallback
    if cleanTitle.count >= 2 {
        return findFirst(win, maxDepth: 22, match: { _, role, title, _, _ in
            guard role == "AXButton", !title.isEmpty, title != "开始新会话", !title.hasPrefix("查看更多") else {
                return false
            }
            return title.contains(cleanTitle) || title.contains(prefix)
        })
    }
    return nil
}

func clickWorkBuddyButton(_ el: AXUIElement) {
    AXUIElementPerformAction(el, "AXScrollToVisible" as CFString)
    usleep(60_000)
    var sizeRef: CFTypeRef?
    var sz = CGSize.zero
    if AXUIElementCopyAttributeValue(el, kAXSizeAttribute as CFString, &sizeRef) == .success, let sVal = sizeRef {
        AXValueGetValue(sVal as! AXValue, .cgSize, &sz)
    }
    if sz.width > 1 && sz.height > 1 {
        clickElementCenter(el)
    } else {
        AXUIElementPerformAction(el, kAXPressAction as CFString)
    }
}

func switchWorkBuddySession(win: AXUIElement, sessionId: String, sessionTitle: String) -> String {
    if sessionId.isEmpty { return "empty-session" }
    ensureWorkBuddySidebarOpen(win)

    if sessionId == "new" {
        if let newBtn = findFirst(win, maxDepth: 22, match: { _, role, title, desc, _ in
            return role == "AXButton" && (title == "开始新会话" || desc == "开始新会话" || title.contains("新会话"))
        }) {
            clickWorkBuddyButton(newBtn)
            usleep(320_000)
            return "workbuddy-new"
        }
        return "workbuddy-new-not-found"
    }

    let cleanTitle = sessionTitle.trimmingCharacters(in: .whitespacesAndNewlines)
    if cleanTitle.isEmpty { return "workbuddy-empty-title" }

    // 1. Direct match in visible sidebar list
    if let btn = findWorkBuddySessionButton(win, cleanTitle) {
        clickWorkBuddyButton(btn)
        usleep(320_000)
        return "workbuddy-switched-sidebar"
    }

    // 2. Click "查看更多" to expand recent list and retry
    if let moreBtn = findFirst(win, maxDepth: 22, match: { _, role, title, _, _ in
        return role == "AXButton" && title.hasPrefix("查看更多")
    }) {
        clickWorkBuddyButton(moreBtn)
        usleep(280_000)
        if let btn = findWorkBuddySessionButton(win, cleanTitle) {
            clickWorkBuddyButton(btn)
            usleep(320_000)
            return "workbuddy-switched-more"
        }
    }

    // 3. Fallback: click "搜索" button, paste title, press Return
    if let searchBtn = findFirst(win, maxDepth: 20, match: { _, role, title, desc, _ in
        return role == "AXButton" && (desc == "搜索" || title == "搜索")
    }) {
        clickWorkBuddyButton(searchBtn)
        usleep(250_000)

        let pb = NSPasteboard.general
        pb.clearContents()
        pb.setString(String(cleanTitle.prefix(32)), forType: .string)
        sendKeystroke(keyCode: 9, flags: .maskCommand) // Cmd+V
        usleep(380_000)
        sendKeystroke(keyCode: 36, flags: []) // Return
        usleep(320_000)
        return "workbuddy-switched-search"
    }

    return "workbuddy-session-not-found"
}

func triggerMenuItem(_ axApp: AXUIElement, menu menuName: String, item itemName: String) -> Bool {
    var mbRef: CFTypeRef?
    guard AXUIElementCopyAttributeValue(axApp, kAXMenuBarAttribute as CFString, &mbRef) == .success,
          let mb = mbRef else {
        return false
    }
    let menuBar = mb as! AXUIElement
    for mbItem in getChildren(menuBar) {
        let title = attrString(mbItem, kAXTitleAttribute)
        if title == menuName || title.localizedCaseInsensitiveContains(menuName) {
            for sub in getChildren(mbItem) {
                for mi in getChildren(sub) {
                    let miTitle = attrString(mi, kAXTitleAttribute)
                    if miTitle == itemName || miTitle.hasPrefix(itemName) {
                        return AXUIElementPerformAction(mi, kAXPressAction as CFString) == .success
                    }
                }
            }
        }
    }
    return false
}

func switchClaudeSession(axApp: AXUIElement, win: AXUIElement, sessionId: String, sessionTitle: String) -> String {
    if sessionId.isEmpty { return "empty-session" }

    if sessionId == "new" {
        if triggerMenuItem(axApp, menu: "File", item: "New Chat") {
            usleep(350_000)
            return "claude-new-menu"
        }
        sendKeystroke(keyCode: 45, flags: .maskCommand) // Cmd+N
        usleep(350_000)
        return "claude-new-hotkey"
    }

    let cleanTitle = sessionTitle.trimmingCharacters(in: .whitespacesAndNewlines)

    // 1. Try direct AX match in case sidebar DOM is exposed
    if let match = findFirst(win, maxDepth: 30, match: { _, role, title, desc, url in
        guard role == "AXLink" || role == "AXButton" else { return false }
        if !url.isEmpty && url.contains(sessionId) { return true }
        if cleanTitle.count >= 2 {
            let prefix = String(cleanTitle.prefix(18))
            return title.contains(prefix) || desc.contains(prefix)
        }
        return false
    }) {
        clickWorkBuddyButton(match)
        usleep(320_000)
        return "claude-switched-direct"
    }

    // 2. Use native Claude menu Go -> Search… (or Cmd+K)
    if !cleanTitle.isEmpty {
        let openedSearch = triggerMenuItem(axApp, menu: "Go", item: "Search")
        if !openedSearch {
            sendKeystroke(keyCode: 40, flags: .maskCommand) // Cmd+K
        }
        usleep(280_000)

        let pb = NSPasteboard.general
        pb.clearContents()
        pb.setString(String(cleanTitle.prefix(32)), forType: .string)
        sendKeystroke(keyCode: 9, flags: .maskCommand) // Cmd+V
        usleep(420_000)
        sendKeystroke(keyCode: 36, flags: []) // Return
        usleep(340_000)
        return "claude-switched-search"
    }

    return "claude-no-title"
}

func switchCodexSession(axApp: AXUIElement, win: AXUIElement, sessionId: String, sessionTitle: String) -> String {
    if sessionId.isEmpty { return "empty-session" }

    if sessionId == "new" {
        if let newBtn = findFirst(win, maxDepth: 28, match: { _, role, title, desc, _ in
            guard role == "AXButton" || role == "AXLink" else { return false }
            let combined = "\(title) \(desc)".lowercased()
            return combined.contains("new chat") || combined.contains("new thread") ||
                   combined.contains("new session") || combined.contains("new task") ||
                   combined.contains("新建") || combined.contains("新会话")
        }) {
            clickWorkBuddyButton(newBtn)
            usleep(320_000)
            return "codex-new-button"
        }
        if triggerMenuItem(axApp, menu: "File", item: "New") {
            usleep(320_000)
            return "codex-new-menu"
        }
        sendKeystroke(keyCode: 45, flags: .maskCommand) // Cmd+N
        usleep(320_000)
        return "codex-new-hotkey"
    }

    let cleanTitle = sessionTitle.trimmingCharacters(in: .whitespacesAndNewlines)
    let prefix = String(cleanTitle.prefix(18))

    if let match = findFirst(win, maxDepth: 30, match: { _, role, title, desc, url in
        guard role == "AXLink" || role == "AXButton" else { return false }
        if !url.isEmpty && url.contains(sessionId) { return true }
        if prefix.count >= 2 {
            return title.contains(prefix) || desc.contains(prefix)
        }
        return false
    }) {
        clickWorkBuddyButton(match)
        usleep(320_000)
        return "codex-switched-direct"
    }

    if !cleanTitle.isEmpty {
        sendKeystroke(keyCode: 40, flags: .maskCommand) // Cmd+K search
        usleep(260_000)
        let pb = NSPasteboard.general
        pb.clearContents()
        pb.setString(String(cleanTitle.prefix(32)), forType: .string)
        sendKeystroke(keyCode: 9, flags: .maskCommand) // Cmd+V
        usleep(380_000)
        sendKeystroke(keyCode: 36, flags: []) // Return
        usleep(320_000)
        return "codex-switched-search"
    }

    return "codex-session-not-found"
}

func writeFileToClipboard(filePath: String) {
    let pb = NSPasteboard.general
    pb.clearContents()

    let ext = (filePath as NSString).pathExtension.lowercased()
    let isVideo = ["mp4", "mov", "webm", "m4v"].contains(ext)
    let fileUrl = NSURL(fileURLWithPath: filePath)

    if isVideo {
        // Native Finder file pasteboard item for video attachments
        pb.writeObjects([fileUrl])
    } else if let image = NSImage(contentsOfFile: filePath),
              let tiff = image.tiffRepresentation,
              let rep = NSBitmapImageRep(data: tiff),
              let png = rep.representation(using: .png, properties: [:]) {
        // Pure PNG + TIFF image data (prevents duplicate attachments in Chromium/Electron)
        pb.declareTypes([.png, .tiff], owner: nil)
        pb.setData(png, forType: .png)
        pb.setData(tiff, forType: .tiff)
    } else {
        pb.writeObjects([fileUrl])
    }
}

func snapshotPasteboard() -> [[(NSPasteboard.PasteboardType, Data)]] {
    let pb = NSPasteboard.general
    guard let items = pb.pasteboardItems else { return [] }
    return items.map { item in
        item.types.compactMap { t in
            if let d = item.data(forType: t) {
                return (t, d)
            }
            return nil
        }
    }.filter { !$0.isEmpty }
}

func restorePasteboard(_ snapshot: [[(NSPasteboard.PasteboardType, Data)]]) {
    let pb = NSPasteboard.general
    pb.clearContents()
    if snapshot.isEmpty { return }
    let items: [NSPasteboardItem] = snapshot.map { pairs in
        let item = NSPasteboardItem()
        for (t, d) in pairs {
            item.setData(d, forType: t)
        }
        return item
    }
    pb.writeObjects(items)
}

func findTargetApp(agentId: String) -> NSRunningApplication? {
    let running = NSWorkspace.shared.runningApplications
    let guiApps = running.filter { $0.activationPolicy == .regular }
    if agentId == "workbuddy" {
        return guiApps.first(where: { $0.localizedName == "WorkBuddy" })
            ?? guiApps.first(where: { ($0.localizedName ?? "").localizedCaseInsensitiveContains("workbuddy") })
    }
    if agentId == "claude" {
        return guiApps.first(where: { $0.localizedName == "Claude" })
            ?? guiApps.first(where: { ($0.localizedName ?? "").localizedCaseInsensitiveContains("claude") })
    }
    if agentId == "codex" {
        if let codex = guiApps.first(where: { ($0.localizedName ?? "").localizedCaseInsensitiveContains("codex") }) {
            return codex
        }
        // Fallback for CLI codex users: prefer active/running terminal app
        let termNames = ["Ghostty", "iTerm2", "Warp", "Terminal", "Cursor", "Code"]
        for name in termNames {
            if let term = guiApps.first(where: { $0.localizedName == name }) {
                return term
            }
        }
        return nil
    }
    // Default / antigravity: prefer Antigravity 2.0 App, then Antigravity IDE
    return guiApps.first(where: { $0.localizedName == "Antigravity" })
        ?? guiApps.first(where: { $0.localizedName == "Antigravity IDE" })
}

func findEnabledSendButton(_ win: AXUIElement) -> AXUIElement? {
    return findFirst(win, maxDepth: 40, match: { el, role, title, desc, _ in
        guard role == "AXButton" else { return false }
        let combined = "\(title) \(desc)".lowercased()
        let matchesSend =
            desc == "发送" || title == "发送" ||
            combined.contains("send message") || combined.contains("submit") ||
            combined == "send"
        guard matchesSend else { return false }
        var enRef: CFTypeRef?
        if AXUIElementCopyAttributeValue(el, kAXEnabledAttribute as CFString, &enRef) == .success,
           let enabled = enRef as? Bool {
            return enabled
        }
        return true
    })
}

func submitComposer(_ win: AXUIElement, appName: String) -> String {
    // Allow time for attachment preview/upload inside the desktop composer
    usleep(420_000)

    if appName != "Antigravity" {
        for _ in 0..<10 {
            if let btn = findEnabledSendButton(win) {
                clickWorkBuddyButton(btn)
                return "clicked-send"
            }
            usleep(100_000)
        }
    }

    _ = focusTextArea(win)
    usleep(80_000)
    sendKeystroke(keyCode: 36, flags: []) // Return
    return "pressed-return"
}

func writeTextToClipboard(_ text: String) {
    let pb = NSPasteboard.general
    pb.clearContents()
    pb.setString(text, forType: .string)
}

let args = parseArgs()
var filePaths: [String] = []
if let single = args["file"], !single.isEmpty, FileManager.default.fileExists(atPath: single) {
    filePaths.append(single)
}
if let listPath = args["files-file"], !listPath.isEmpty,
   let rawList = try? String(contentsOfFile: listPath, encoding: .utf8) {
    for line in rawList.components(separatedBy: .newlines) {
        let trimmed = line.trimmingCharacters(in: .whitespacesAndNewlines)
        if !trimmed.isEmpty, FileManager.default.fileExists(atPath: trimmed), !filePaths.contains(trimmed) {
            filePaths.append(trimmed)
        }
    }
}

var promptText = ""
if let textPath = args["text-file"], !textPath.isEmpty,
   let rawText = try? String(contentsOfFile: textPath, encoding: .utf8) {
    promptText = rawText.trimmingCharacters(in: .whitespacesAndNewlines)
}

if filePaths.isEmpty && promptText.isEmpty {
    fputs("Missing --file, --files-file, or --text-file\n", stderr)
    exit(1)
}

let agentId = args["agent"] ?? "antigravity"
let sessionId = args["session"] ?? ""
let sessionTitle = args["title"] ?? ""
let skipSwitch = (args["skip-switch"] ?? "0") == "1"
let clipboardOnly = (args["clipboard-only"] ?? "0") == "1"
let shouldRestoreClipboard = (args["restore-clipboard"] ?? "0") == "1"
let shouldAutoSubmit = (args["auto-submit"] ?? "0") == "1"
let requireLiveApp = (args["require-app"] ?? "0") == "1"

if clipboardOnly {
    if let firstFile = filePaths.first {
        writeFileToClipboard(filePath: firstFile)
    } else if !promptText.isEmpty {
        writeTextToClipboard(promptText)
    }
    print("clipboardOnly=1 injected=0")
    exit(0)
}

let isTrusted = AXIsProcessTrusted()
guard let targetApp = findTargetApp(agentId: agentId) else {
    if !requireLiveApp, let firstFile = filePaths.first {
        writeFileToClipboard(filePath: firstFile)
    }
    print("trusted=\(isTrusted) app=none injected=0 reason=app_not_running agent=\(agentId) session=\(sessionId)")
    exit(0)
}

if requireLiveApp && !isTrusted {
    print("trusted=false app=\(targetApp.localizedName ?? "-") injected=0 reason=accessibility_denied agent=\(agentId) session=\(sessionId)")
    exit(0)
}

let savedClipboard = shouldRestoreClipboard ? snapshotPasteboard() : []

let wasActive = targetApp.isActive
if targetApp.isHidden {
    targetApp.unhide()
}
targetApp.activate()
if !wasActive {
    usleep(220_000)
}

let axApp = AXUIElementCreateApplication(targetApp.processIdentifier)
AXUIElementSetAttributeValue(axApp, "AXManualAccessibility" as CFString, kCFBooleanTrue)
usleep(140_000)

var switchStatus = "skipped"
var focusedInput = false
var targetWin: AXUIElement?
var winsRef: CFTypeRef?
if AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &winsRef) != .success ||
   ((winsRef as? [AXUIElement])?.isEmpty ?? true) {
    // If Claude main window was closed to tray, restore it via Window -> Show Main Window
    if (targetApp.localizedName ?? "").localizedCaseInsensitiveContains("claude") {
        _ = triggerMenuItem(axApp, menu: "Window", item: "Show Main Window")
        usleep(280_000)
        AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &winsRef)
    }
}

if let wins = winsRef as? [AXUIElement],
   let win = wins.first {
    targetWin = win
    // Unminimize window if minimized
    var minRef: CFTypeRef?
    if AXUIElementCopyAttributeValue(win, kAXMinimizedAttribute as CFString, &minRef) == .success,
       (minRef as? Bool) == true {
        AXUIElementSetAttributeValue(win, kAXMinimizedAttribute as CFString, kCFBooleanFalse)
        usleep(200_000)
    }

    let appName = targetApp.localizedName ?? ""
    if !skipSwitch && !sessionId.isEmpty {
        if appName == "Antigravity" {
            switchStatus = switchAntigravitySession(win: win, sessionId: sessionId, sessionTitle: sessionTitle)
        } else if appName.localizedCaseInsensitiveContains("workbuddy") {
            switchStatus = switchWorkBuddySession(win: win, sessionId: sessionId, sessionTitle: sessionTitle)
        } else if appName.localizedCaseInsensitiveContains("claude") {
            switchStatus = switchClaudeSession(axApp: axApp, win: win, sessionId: sessionId, sessionTitle: sessionTitle)
        } else if appName.localizedCaseInsensitiveContains("codex") {
            switchStatus = switchCodexSession(axApp: axApp, win: win, sessionId: sessionId, sessionTitle: sessionTitle)
        }
    }

    // Retry focusing the chat input textarea until mounted (up to ~800ms)
    let isTerminal = ["Ghostty", "iTerm2", "Warp", "Terminal"].contains(appName)
    if !isTerminal {
        for _ in 0..<8 {
            if focusTextArea(win) {
                focusedInput = true
                break
            }
            usleep(70_000)
        }
        usleep(100_000)
    } else {
        focusedInput = true
    }
}

if requireLiveApp && !focusedInput {
    if shouldRestoreClipboard {
        restorePasteboard(savedClipboard)
    }
    print("trusted=\(isTrusted) app=\(targetApp.localizedName ?? "-") injected=0 reason=input_not_focused agent=\(agentId) session=\(sessionId) switch=\(switchStatus)")
    exit(0)
}

for (idx, fp) in filePaths.enumerated() {
    writeFileToClipboard(filePath: fp)
    usleep(60_000)
    sendKeystroke(keyCode: 9, flags: .maskCommand) // Cmd + V
    if idx < filePaths.count - 1 || !promptText.isEmpty {
        usleep(180_000)
    }
}

if !promptText.isEmpty {
    writeTextToClipboard(promptText)
    usleep(60_000)
    sendKeystroke(keyCode: 9, flags: .maskCommand) // Cmd + V
    usleep(80_000)
}

var submitStatus = "draft"
if shouldAutoSubmit {
    if let win = targetWin {
        submitStatus = submitComposer(win, appName: targetApp.localizedName ?? "")
    } else {
        usleep(420_000)
        sendKeystroke(keyCode: 36, flags: [])
        submitStatus = "pressed-return"
    }
}

if shouldRestoreClipboard {
    usleep(260_000)
    restorePasteboard(savedClipboard)
}
print("trusted=\(isTrusted) app=\(targetApp.localizedName ?? "-") injected=1 agent=\(agentId) session=\(sessionId) switch=\(switchStatus) focusInput=\(focusedInput) submit=\(submitStatus)")
