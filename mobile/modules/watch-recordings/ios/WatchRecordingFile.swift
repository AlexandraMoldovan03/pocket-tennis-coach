import Foundation

/// Reads the summary of a recording. The layout is described in
/// targets/watch/RecordingFile.swift.
struct WatchRecordingFile {
  let header: [String: Any]
  let durationS: Double
  let motionSamples: Int

  init?(url: URL) {
    guard let data = try? Data(contentsOf: url, options: .mappedIfSafe), data.count >= 8,
          data.prefix(4) == Data("PTCW".utf8) else { return nil }
    func uint32(_ at: Int) -> Int {
      Int(UInt32(littleEndian: data.withUnsafeBytes { $0.loadUnaligned(fromByteOffset: at, as: UInt32.self) }))
    }
    let headerEnd = 8 + uint32(4)
    guard headerEnd <= data.count,
          let header = (try? JSONSerialization.jsonObject(with: data[8..<headerEnd])) as? [String: Any] else { return nil }

    var offset = headerEnd
    var samples = 0
    var last: Float = 0
    while offset + 5 <= data.count {
      let kind = data[offset]
      let count = uint32(offset + 1)
      guard kind == 1 || kind == 2 else { break }
      let width = (kind == 1 ? 10 : 4) * 4
      let end = offset + 5 + count * width
      guard count > 0, end <= data.count else { break }  // a block cut short by a crash
      if kind == 1 {
        samples += count
        last = data.withUnsafeBytes { $0.loadUnaligned(fromByteOffset: end - width, as: Float.self) }
      }
      offset = end
    }
    self.header = header
    durationS = Double(last)
    motionSamples = samples
  }
}
