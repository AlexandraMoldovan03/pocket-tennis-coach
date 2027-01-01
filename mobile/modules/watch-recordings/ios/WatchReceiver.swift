import Foundation
import WatchConnectivity

/// Saves the recordings the watch sends. It starts with the app, not with the
/// screen that lists them: iOS can launch the app in the background to deliver.
final class WatchReceiver: NSObject, WCSessionDelegate {
  static let shared = WatchReceiver()

  var onChange: (() -> Void)?

  let folder: URL = {
    let documents = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
    let url = documents.appendingPathComponent("WatchRecordings", isDirectory: true)
    try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    return url
  }()

  func activate() {
    guard WCSession.isSupported() else { return }
    WCSession.default.delegate = self
    WCSession.default.activate()
  }

  func list() -> [[String: Any]] {
    let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: [.fileSizeKey])) ?? []
    return files.filter { $0.pathExtension == "ptcw" }
      .sorted { $0.lastPathComponent > $1.lastPathComponent }
      .map { url in
        let recording = WatchRecordingFile(url: url)
        return [
          "name": url.lastPathComponent,
          "uri": url.absoluteString,
          "sizeBytes": (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0,
          "drill": recording?.header["drill"] as? String as Any,
          "source": recording?.header["source"] as? String as Any,
          "startedAtMs": recording?.header["started_at_ms"] as? Double as Any,
          "durationS": recording?.durationS as Any,
          "motionSamples": recording?.motionSamples as Any,
        ]
      }
  }

  func delete(name: String) throws {
    // Only a bare file name, so nothing outside the folder can be removed.
    guard name == (name as NSString).lastPathComponent, name.hasSuffix(".ptcw") else { throw CocoaError(.fileNoSuchFile) }
    try FileManager.default.removeItem(at: folder.appendingPathComponent(name))
  }

  func status() -> [String: Bool] {
    guard WCSession.isSupported() else { return ["isPaired": false, "isWatchAppInstalled": false] }
    let session = WCSession.default
    return ["isPaired": session.isPaired, "isWatchAppInstalled": session.isWatchAppInstalled]
  }

  // The file is removed by the system when this method returns.
  func session(_ session: WCSession, didReceive file: WCSessionFile) {
    let name = (file.metadata?["name"] as? String ?? file.fileURL.lastPathComponent) as NSString
    let target = folder.appendingPathComponent(name.lastPathComponent)
    do {
      if FileManager.default.fileExists(atPath: target.path) {
        try FileManager.default.removeItem(at: target)
      }
      try FileManager.default.moveItem(at: file.fileURL, to: target)
      session.transferUserInfo(["saved": name.lastPathComponent])  // the watch may now delete its copy
      onChange?()
    } catch {
      NSLog("WatchRecordings: could not save %@: %@", name, error.localizedDescription)
    }
  }

  func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
    onChange?()
  }

  func sessionWatchStateDidChange(_ session: WCSession) {
    onChange?()
  }

  func sessionDidBecomeInactive(_ session: WCSession) {}

  // Another watch was paired.
  func sessionDidDeactivate(_ session: WCSession) {
    session.activate()
  }
}
