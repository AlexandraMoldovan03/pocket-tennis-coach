import SwiftUI

@main
struct WatchApp: App {
  @StateObject private var recorder = Recorder()

  var body: some Scene {
    WindowGroup {
      RecordView(recorder: recorder)
    }
  }
}
