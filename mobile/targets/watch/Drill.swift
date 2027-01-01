import Foundation

/// What the player says they will hit. Recording one kind at a time labels
/// every stroke of the file at once. The raw values are read by ml/watch.
enum Drill: String, CaseIterable, Identifiable {
  case mixed
  case forehandTopspin = "forehand_topspin"
  case forehandSlice = "forehand_slice"
  case backhandTopspin = "backhand_topspin"
  case backhandSlice = "backhand_slice"
  case serve
  case noStrokes = "no_strokes"

  var id: String { rawValue }

  var title: String {
    switch self {
    case .mixed: "Mixed"
    case .forehandTopspin: "Forehand topspin"
    case .forehandSlice: "Forehand slice"
    case .backhandTopspin: "Backhand topspin"
    case .backhandSlice: "Backhand slice"
    case .serve: "Serve"
    case .noStrokes: "No strokes"
    }
  }
}
