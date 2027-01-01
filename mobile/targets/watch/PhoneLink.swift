import Foundation
import WatchConnectivity

/// Sends finished recordings to the iPhone. A file stays on the watch until the
/// phone answers that it has saved it, so nothing is lost if a transfer fails.
final class PhoneLink: NSObject, WCSessionDelegate {
  static let folder: URL = {
    let url = URL.documentsDirectory.appending(path: "Recordings", directoryHint: .isDirectory)
    try? FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
    return url
  }()

  /// Set to the number of files the phone has not confirmed yet.
  var onWaitingChange: ((Int) -> Void)?
  /// The file still being written, which must not be sent.
  var openFile: URL?

  func activate() {
    guard WCSession.isSupported() else { return }
    WCSession.default.delegate = self
    WCSession.default.activate()
  }

  func sendWaiting() {
    let files = waiting()
    onWaitingChange?(files.count)
    guard WCSession.default.activationState == .activated else { return }
    let onTheWay = Set(WCSession.default.outstandingFileTransfers.map(\.file.fileURL.lastPathComponent))
    for file in files where !onTheWay.contains(file.lastPathComponent) {
      WCSession.default.transferFile(file, metadata: ["name": file.lastPathComponent])
    }
  }

  private func waiting() -> [URL] {
    let files = (try? FileManager.default.contentsOfDirectory(at: Self.folder, includingPropertiesForKeys: nil)) ?? []
    return files.filter { $0.pathExtension == "ptcw" && $0.lastPathComponent != openFile?.lastPathComponent }
  }

  func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
    DispatchQueue.main.async { self.sendWaiting() }
  }

  func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any] = [:]) {
    guard let name = userInfo["saved"] as? String else { return }
    DispatchQueue.main.async {
      if let file = self.waiting().first(where: { $0.lastPathComponent == name }) {
        try? FileManager.default.removeItem(at: file)
      }
      self.onWaitingChange?(self.waiting().count)
    }
  }
}
