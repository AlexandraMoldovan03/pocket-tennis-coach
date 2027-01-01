import Foundation
import WatchKit

@MainActor
final class Recorder: ObservableObject {
  enum Phase {
    case idle
    case starting
    case recording(since: Date)
  }

  @Published private(set) var phase = Phase.idle
  @Published private(set) var message: String?
  @Published private(set) var waitingToSend = 0

  private let workout = WorkoutKeeper()
  private let phone = PhoneLink()
  private var source: MotionSource?
  private var file: RecordingFile?

  init() {
    phone.onWaitingChange = { [weak self] count in
      Task { @MainActor in self?.waitingToSend = count }
    }
    workout.onUnexpectedEnd = { [weak self] in
      self?.finish(message: "The workout was ended, so the recording stopped. It was saved.")
    }
    phone.activate()
  }

  func start(drill: Drill) {
    guard case .idle = phase else { return }
    phase = .starting
    message = nil
    Task {
      let isRunning = await workout.start()
      do {
        try record(drill: drill, workoutIsRunning: isRunning)
      } catch {
        workout.stop()
        phase = .idle
        message = "Recording could not start: \(error.localizedDescription)"
      }
    }
  }

  func stop() {
    finish(message: nil)
  }

  private func record(drill: Drill, workoutIsRunning: Bool) throws {
    guard let source = MotionSources.best(workoutIsRunning: workoutIsRunning) else {
      throw CocoaError(.featureUnsupported)
    }
    let now = Date()
    let origin = ProcessInfo.processInfo.systemUptime
    let device = WKInterfaceDevice.current()
    let stamp = now.formatted(.verbatim("\(year: .defaultDigits)\(month: .twoDigits)\(day: .twoDigits)-\(hour: .twoDigits(clock: .twentyFourHour, hourCycle: .zeroBased))\(minute: .twoDigits)\(second: .twoDigits)", timeZone: .current, calendar: Calendar(identifier: .gregorian)))
    let file = try RecordingFile(
      url: PhoneLink.folder.appending(path: "\(stamp)-\(drill.rawValue).ptcw"),
      header: .init(started_at_ms: now.timeIntervalSince1970 * 1000, drill: drill.rawValue, source: source.name,
                    motion_hz: source.motionHz, accelerometer_hz: source.accelerometerHz,
                    wrist: device.wristLocation == .left ? "left" : "right",
                    crown: device.crownOrientation == .left ? "left" : "right",
                    watchos: device.systemVersion))
    phone.openFile = file.url
    source.start(origin: origin, file: file) { [weak self] error in
      Task { @MainActor in
        self?.finish(message: "The sensors stopped: \(error.localizedDescription) What was recorded is saved.")
      }
    }
    self.source = source
    self.file = file
    phase = .recording(since: now)
    message = workoutIsRunning ? nil : "No workout session: keep the screen on while you play."
    device.play(.start)
  }

  private func finish(message: String?) {
    guard case .recording = phase else { return }
    source?.stop()
    workout.stop()
    self.message = message
    do {
      try file?.close()
    } catch {
      self.message = "Part of the recording could not be saved: \(error.localizedDescription)"
    }
    source = nil
    file = nil
    phone.openFile = nil
    phase = .idle
    WKInterfaceDevice.current().play(.stop)
    phone.sendWaiting()
  }
}
