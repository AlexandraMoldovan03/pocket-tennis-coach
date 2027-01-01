import Foundation

/// One recording, written as it happens so a crash loses at most the last batch.
///
/// Layout, little endian (read by ml/watch/recording.py and WatchRecordingFile
/// on the phone; change `version` when it changes):
///   "PTCW", UInt32 header length, header JSON, then blocks of
///   UInt8 kind, UInt32 sample count, Float32 values.
/// Kind 1, device motion: t, rotation x y z (rad/s), acceleration without
/// gravity x y z (g), gravity x y z (g). Kind 2, raw accelerometer: t, x y z (g).
/// t is in seconds from `started_at_ms`.
final class RecordingFile {
  static let version = 1

  struct Header: Encodable {
    var version = RecordingFile.version
    let started_at_ms: Double
    let drill: String
    let source: String
    let motion_hz: Int
    let accelerometer_hz: Int
    let wrist: String
    let crown: String
    let watchos: String
  }

  enum Kind: UInt8 {
    case motion = 1
    case accelerometer = 2
  }

  let url: URL
  private let handle: FileHandle
  private let queue = DispatchQueue(label: "recording-file")
  private var failure: Error?

  init(url: URL, header: Header) throws {
    self.url = url
    let json = try JSONEncoder().encode(header)
    var data = Data("PTCW".utf8)
    data.append(UInt32(json.count))
    data.append(json)
    try data.write(to: url)
    handle = try FileHandle(forWritingTo: url)
    try handle.seekToEnd()
  }

  func append(_ kind: Kind, samples: Int, values: [Float]) {
    guard samples > 0 else { return }
    queue.async { [self] in
      guard failure == nil else { return }
      var data = Data([kind.rawValue])
      data.append(UInt32(samples))
      values.withUnsafeBytes { data.append(contentsOf: $0) }  // watches are little endian
      do {
        try handle.write(contentsOf: data)
      } catch {
        failure = error
      }
    }
  }

  /// Waits for pending writes; throws if any of them failed (a full disk).
  func close() throws {
    try queue.sync {
      try handle.close()
      if let failure { throw failure }
    }
  }
}

private extension Data {
  mutating func append(_ value: UInt32) {
    Swift.withUnsafeBytes(of: value.littleEndian) { append(contentsOf: $0) }
  }
}
