import HealthKit

/// Runs a tennis workout session while recording. It is what unlocks the fast
/// sensors and keeps the app alive with the wrist down. Without a workout
/// builder nothing is saved to Health.
@MainActor
final class WorkoutKeeper: NSObject, HKWorkoutSessionDelegate {
  private let store = HKHealthStore()
  private var session: HKWorkoutSession?
  private var started: CheckedContinuation<Bool, Never>?
  /// Called when the system ends the session on its own.
  var onUnexpectedEnd: (() -> Void)?

  /// True once the session runs; false when it is unavailable or not allowed.
  func start() async -> Bool {
    guard HKHealthStore.isHealthDataAvailable() else { return false }
    do {
      try await store.requestAuthorization(toShare: [.workoutType()], read: [])
      let configuration = HKWorkoutConfiguration()
      configuration.activityType = .tennis
      configuration.locationType = .unknown
      let session = try HKWorkoutSession(healthStore: store, configuration: configuration)
      session.delegate = self
      self.session = session
      return await withCheckedContinuation { continuation in
        started = continuation
        session.startActivity(with: .now)
        Task {
          try? await Task.sleep(for: .seconds(8))
          finishStarting(false)
        }
      }
    } catch {
      return false
    }
  }

  func stop() {
    let ending = session
    session = nil
    ending?.end()
  }

  private func finishStarting(_ isRunning: Bool) {
    started?.resume(returning: isRunning)
    started = nil
  }

  nonisolated func workoutSession(_ workoutSession: HKWorkoutSession, didChangeTo toState: HKWorkoutSessionState,
                                  from fromState: HKWorkoutSessionState, date: Date) {
    Task { @MainActor in
      switch toState {
      case .running: finishStarting(true)
      case .ended, .stopped: if session === workoutSession { ended() }
      default: break
      }
    }
  }

  nonisolated func workoutSession(_ workoutSession: HKWorkoutSession, didFailWithError error: Error) {
    Task { @MainActor in if session === workoutSession { ended() } }
  }

  private func ended() {
    session = nil
    if started != nil {
      finishStarting(false)
    } else {
      onUnexpectedEnd?()
    }
  }
}
