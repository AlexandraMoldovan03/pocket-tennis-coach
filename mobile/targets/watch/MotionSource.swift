import CoreMotion
import Foundation

/// Sensor samples flattened to the layout of RecordingFile. `origin` is the
/// system uptime at the start, the clock Core Motion stamps its samples with.
protocol MotionSource: AnyObject {
  var name: String { get }
  var motionHz: Int { get }
  var accelerometerHz: Int { get }
  func start(origin: TimeInterval, file: RecordingFile, onError: @escaping (Error) -> Void)
  func stop()
}

enum MotionSources {
  /// The fast sensors (Series 8 / Ultra and later) only deliver during a workout.
  static func best(workoutIsRunning: Bool) -> MotionSource? {
    #if targetEnvironment(simulator)
    return SimulatedMotionSource()
    #else
    if workoutIsRunning, CMBatchedSensorManager.isDeviceMotionSupported,
       CMBatchedSensorManager.isAccelerometerSupported {
      return BatchedMotionSource()
    }
    let standard = StandardMotionSource()
    return standard.isAvailable ? standard : nil
    #endif
  }
}

private func flatten(_ sample: CMDeviceMotion, origin: TimeInterval, into values: inout [Float]) {
  let (r, a, g) = (sample.rotationRate, sample.userAcceleration, sample.gravity)
  values += [Float(sample.timestamp - origin), Float(r.x), Float(r.y), Float(r.z),
             Float(a.x), Float(a.y), Float(a.z), Float(g.x), Float(g.y), Float(g.z)]
}

/// 200 Hz device motion and 800 Hz accelerometer, in batches of about a second.
final class BatchedMotionSource: MotionSource {
  let name = "batched"
  private let manager = CMBatchedSensorManager()
  var motionHz: Int { manager.deviceMotionDataFrequency }
  var accelerometerHz: Int { manager.accelerometerDataFrequency }

  func start(origin: TimeInterval, file: RecordingFile, onError: @escaping (Error) -> Void) {
    manager.startDeviceMotionUpdates { batch, error in
      if let error { return onError(error) }
      guard let batch else { return }
      var values: [Float] = []
      values.reserveCapacity(batch.count * 10)
      for sample in batch { flatten(sample, origin: origin, into: &values) }
      file.append(.motion, samples: batch.count, values: values)
    }
    manager.startAccelerometerUpdates { batch, error in
      if let error { return onError(error) }
      guard let batch else { return }
      var values: [Float] = []
      values.reserveCapacity(batch.count * 4)
      for sample in batch {
        let a = sample.acceleration
        values += [Float(sample.timestamp - origin), Float(a.x), Float(a.y), Float(a.z)]
      }
      file.append(.accelerometer, samples: batch.count, values: values)
    }
  }

  func stop() {
    manager.stopDeviceMotionUpdates()
    manager.stopAccelerometerUpdates()
  }
}

/// 100 Hz device motion, for watches or sessions without the fast sensors.
final class StandardMotionSource: MotionSource {
  let name = "standard"
  let motionHz = 100
  let accelerometerHz = 0
  private let manager = CMMotionManager()
  private let queue: OperationQueue = {
    let queue = OperationQueue()
    queue.maxConcurrentOperationCount = 1
    return queue
  }()
  var isAvailable: Bool { manager.isDeviceMotionAvailable }

  func start(origin: TimeInterval, file: RecordingFile, onError: @escaping (Error) -> Void) {
    manager.deviceMotionUpdateInterval = 1 / Double(motionHz)
    manager.startDeviceMotionUpdates(to: queue) { sample, error in
      if let error { return onError(error) }
      guard let sample else { return }
      var values: [Float] = []
      flatten(sample, origin: origin, into: &values)
      file.append(.motion, samples: 1, values: values)
    }
  }

  func stop() {
    manager.stopDeviceMotionUpdates()
    queue.waitUntilAllOperationsAreFinished()
  }
}

#if targetEnvironment(simulator)
/// The simulator has no motion sensors. This generated signal only exercises
/// the file and the transfer; the file says "simulated" and is not tennis data.
final class SimulatedMotionSource: MotionSource {
  let name = "simulated"
  let motionHz = 200
  let accelerometerHz = 800
  private var timer: DispatchSourceTimer?
  private var second = 0

  func start(origin: TimeInterval, file: RecordingFile, onError: @escaping (Error) -> Void) {
    let timer = DispatchSource.makeTimerSource(queue: DispatchQueue(label: "simulated-motion"))
    timer.schedule(deadline: .now() + 1, repeating: 1)
    timer.setEventHandler { [self] in
      let motion = (0..<motionHz).flatMap { i -> [Float] in
        let t = Float(second) + Float(i) / Float(motionHz)
        return [t, 0, 0, 20 * bump(t), 3 * bump(t), 0, 0, 0, 0, -1]
      }
      let raw = (0..<accelerometerHz).flatMap { i -> [Float] in
        let t = Float(second) + Float(i) / Float(accelerometerHz)
        return [t, 3 * bump(t), 0, -1]
      }
      file.append(.motion, samples: motionHz, values: motion)
      file.append(.accelerometer, samples: accelerometerHz, values: raw)
      second += 1
    }
    timer.resume()
    self.timer = timer
  }

  func stop() { timer?.cancel() }

  /// A 0.1 s bump in the middle of every third second.
  private func bump(_ t: Float) -> Float {
    let offset = (t.truncatingRemainder(dividingBy: 3) - 1.5) / 0.05
    return exp(-offset * offset)
  }
}
#endif
