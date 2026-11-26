import Cocoa
import ApplicationServices
import Foundation

// Usage:
//   mac-session-paste --file <path> --agent <agentId> --session <sessionId|new> --title <sessionTitle> --skip-switch <0|1>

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

func findTargetApp(agentId: String) -> NSRunningApplication? {
    let running = NSWorkspace.shared.runningApplications
    if agentId == "workbuddy" {
        return running.first(where: { $0.localizedName == "WorkBuddy" })
            ?? running.first(where: { ($0.localizedName ?? "").contains("WorkBuddy") })
    }
    if agentId == "codex" {
        if let codex = running.first(where: { ($0.localizedName ?? "").localizedCaseInsensitiveContains("codex") }) {
            return codex
        }
    }
    // Default / antigravity: prefer Antigravity 2.0 App, then Antigravity IDE
    return running.first(where: { $0.localizedName == "Antigravity" })
        ?? running.first(where: { $0.localizedName == "Antigravity IDE" })
}

let args = parseArgs()
guard let filePath = args["file"], !filePath.isEmpty, FileManager.default.fileExists(atPath: filePath) else {
    fputs("Missing or invalid --file\n", stderr)
    exit(1)
}

let agentId = args["agent"] ?? "antigravity"
let sessionId = args["session"] ?? ""
let sessionTitle = args["title"] ?? ""
let skipSwitch = (args["skip-switch"] ?? "0") == "1"

guard let targetApp = findTargetApp(agentId: agentId) else {
    // Still copy to clipboard even if no target app is running
    writeFileToClipboard(filePath: filePath)
    exit(0)
}

let wasActive = targetApp.isActive
targetApp.activate()
if !wasActive {
    usleep(140_000)
}

let axApp = AXUIElementCreateApplication(targetApp.processIdentifier)
AXUIElementSetAttributeValue(axApp, "AXManualAccessibility" as CFString, kCFBooleanTrue)
usleep(120_000)

var switchStatus = "skipped"
var focusedInput = false
var winsRef: CFTypeRef?
if AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &winsRef) == .success,
   let wins = winsRef as? [AXUIElement],
   let win = wins.first {
    if !skipSwitch && targetApp.localizedName == "Antigravity" && !sessionId.isEmpty {
        switchStatus = switchAntigravitySession(win: win, sessionId: sessionId, sessionTitle: sessionTitle)
    }

    // Retry focusing the chat input textarea until mounted (up to ~800ms)
    for _ in 0..<10 {
        if focusTextArea(win) {
            focusedInput = true
            break
        }
        usleep(80_000)
    }
    usleep(100_000)
}

writeFileToClipboard(filePath: filePath)
usleep(60_000)
sendKeystroke(keyCode: 9, flags: .maskCommand) // Cmd + V
print("trusted=\(AXIsProcessTrusted()) app=\(targetApp.localizedName ?? "-") session=\(sessionId) switch=\(switchStatus) focusInput=\(focusedInput)")
