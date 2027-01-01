import ExpoModulesCore

public class WatchRecordingsAppDelegate: ExpoAppDelegateSubscriber {
  public func application(_ application: UIApplication,
                          didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    WatchReceiver.shared.activate()
    return true
  }
}

public class WatchRecordingsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("WatchRecordings")

    Events("onChange")

    OnStartObserving {
      WatchReceiver.shared.onChange = { [weak self] in self?.sendEvent("onChange") }
    }

    OnStopObserving {
      WatchReceiver.shared.onChange = nil
    }

    Function("getStatus") { WatchReceiver.shared.status() }

    AsyncFunction("list") { WatchReceiver.shared.list() }

    AsyncFunction("delete") { (name: String) in
      try WatchReceiver.shared.delete(name: name)
    }
  }
}
