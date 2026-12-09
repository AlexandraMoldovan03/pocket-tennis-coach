"""Feedback → a practice drill ("Try this").

Each drill answers one improvement item from the FeedbackGenerator. The drills
are standard coaching exercises chosen for this prototype; the app has not
measured whether they work, so they are labelled as suggestions. What the app
can do is say which metric should move if the drill helps, so the player can
film again and check (the `check` text).

Drills are picked when a result is sent, not stored with the session, so every
session, old ones included, shows the current catalogue.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any


@dataclass(frozen=True)
class Drill:
    title: str
    # Why this drill targets the observation, in one sentence.
    purpose: str
    steps: tuple[str, ...]
    dose: str
    cue: str
    # Which measurement should change if the drill helps.
    check: str

    def to_dict(self) -> dict[str, Any]:
        data = asdict(self)
        data["steps"] = list(self.steps)
        return data


_CATALOGUE: dict[str, Drill] = {
    "knee_bend_limited": Drill(
        title="Sit, then lift",
        purpose="Loading the legs before the swing lets you push up into the ball instead of hitting with the arm alone.",
        steps=(
            "Stand sideways as if preparing a forehand, a ball or cone on the ground just outside your back foot.",
            "Bend both knees until your free hand could touch it, keeping your back straight.",
            "From that low position, push up through your legs as you shadow-swing forward.",
            "Once it feels natural, do the same with a partner feeding easy balls.",
        ),
        dose="3 sets of 10 shadow swings, then 20 fed balls.",
        cue="Sit, then lift.",
        check="Film again: the median minimum knee angle should drop below 150°.",
    ),
    "rotation_limited": Drill(
        title="Shoulder turn with the racket across your chest",
        purpose="Turning the shoulders further than the hips stores energy that the forward swing releases.",
        steps=(
            "Hold the racket across your chest with both hands, as if hugging it.",
            "Turn your shoulders until your front shoulder points at the incoming ball; let your hips turn less.",
            "Pause one second, then unwind, hips first and shoulders after.",
            "Then rally: on each forehand, point your free hand at the ball while you turn.",
        ),
        dose="2 sets of 10 slow turns, then 20 fed balls.",
        cue="Show your back to the net.",
        check=(
            "Film again: the median maximum shoulder–hip separation should rise above 20°. "
            "This angle is estimated from one camera, so compare videos filmed from the same spot."
        ),
    ),
    "elbow_consistency": Drill(
        title="Freeze at contact",
        purpose="Feeling the same arm shape at contact on every swing makes the hit repeatable.",
        steps=(
            "Shadow-swing slowly and stop exactly where you would hit the ball, slightly in front of your body.",
            "Hold for two seconds and notice the bend in your elbow.",
            "Drop a ball yourself and hit it gently, aiming to stop in that same position.",
            "Increase the pace only when the frozen position looks the same each time.",
        ),
        dose="10 frozen shadow swings, then 3 sets of 10 drop-feed balls.",
        cue="Same arm, every ball.",
        check="Film again: the spread of elbow angles at impact should fall below 15°.",
    ),
    "speed_consistency": Drill(
        title="Same speed, ten in a row",
        purpose="A swing that varies in speed varies in depth; a fixed effort level builds a repeatable rhythm.",
        steps=(
            "Rally or use a feeder and hit forehands at about 70% of your full effort.",
            "Aim every ball past the service line, without trying to hit harder.",
            "Count how many of 10 land deep; move up to 80% only after 8 of 10.",
        ),
        dose="3 rounds of 10 balls.",
        cue="Smooth, not hard.",
        check="Film again: the variation in peak wrist speed should fall below 15%.",
    ),
}


def _is_inconsistent_speed(evidence: dict[str, Any]) -> bool:
    cv = evidence.get("coefficient_of_variation")
    threshold = evidence.get("threshold_cv")
    return isinstance(cv, (int, float)) and isinstance(threshold, (int, float)) and cv > threshold


def drill_for(feedback_id: str, evidence: dict[str, Any]) -> Drill | None:
    """The drill for one feedback item, or None if it needs no practice.

    Strengths, neutral style notes and recording problems get no drill. The
    speed item has one id for both outcomes, so its evidence decides.
    """
    if feedback_id == "speed_consistency" and not _is_inconsistent_speed(evidence):
        return None
    return _CATALOGUE.get(feedback_id)
