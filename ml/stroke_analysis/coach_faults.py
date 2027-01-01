"""The faults a coach can mark on a stroke: the vocabulary a model learns from.

The list is a draft to be reviewed with a coach. An `id` is stored with every
label, so it must never change meaning: add a new one instead. Coaches can also
type faults that are missing here; those are kept as free text.

`sees` says what a model would need to recognise the fault:
- "body": the body landmarks MediaPipe already gives;
- "racket": the racket's path or angle, today only a rough box;
- "ball": where the ball is, which is not tracked yet;
- "hand": grip and fingers, usually too small in a video of the whole body.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Any, Literal

Sees = Literal["body", "racket", "ball", "hand"]

STROKE_TYPES: dict[str, str] = {
    "forehand_topspin": "Forehand lift",
    "forehand_flat": "Forehand plat",
    "forehand_slice": "Forehand slice",
    "backhand_topspin": "Backhand lift",
    "backhand_flat": "Backhand plat",
    "backhand_slice": "Backhand slice",
    "forehand_volley": "Voleu de forehand",
    "backhand_volley": "Voleu de backhand",
    "serve": "Serviciu",
    "smash": "Smash",
}
_GROUND = tuple(t for t in STROKE_TYPES if t.endswith(("_topspin", "_flat", "_slice")))
_BACKHAND = ("backhand_topspin", "backhand_flat", "backhand_slice")
_SLICE = ("forehand_slice", "backhand_slice")
_VOLLEY = ("forehand_volley", "backhand_volley")
_OVERHEAD = ("serve", "smash")
_RALLY = _GROUND + _VOLLEY
_SWING = tuple(t for t in _GROUND if t not in _SLICE)

# Group id → (Romanian title, stroke types it is shown for)
GROUPS: dict[str, tuple[str, tuple[str, ...]]] = {
    "preparation": ("Pregătire", tuple(STROKE_TYPES)),
    "footwork": ("Picioare și poziționare", tuple(STROKE_TYPES)),
    "body": ("Corp și echilibru", tuple(STROKE_TYPES)),
    "contact": ("Contact cu mingea", tuple(STROKE_TYPES)),
    "arm_racket": ("Braț și rachetă", tuple(STROKE_TYPES)),
    "finish": ("Terminare și revenire", tuple(STROKE_TYPES)),
    "backhand": ("Specific backhand", _BACKHAND),
    "slice": ("Specific slice", _SLICE),
    "volley": ("Specific voleu", _VOLLEY),
    "overhead": ("Specific serviciu și smash", _OVERHEAD),
}


@dataclass(frozen=True)
class Fault:
    id: str
    group: str
    ro: str  # on the coach's page
    en: str  # for the app, later
    sees: Sees
    strokes: tuple[str, ...]


def _fault(id: str, group: str, ro: str, en: str, sees: Sees = "body",
           strokes: tuple[str, ...] | None = None) -> Fault:
    return Fault(id, group, ro, en, sees, strokes or GROUPS[group][1])


FAULTS: tuple[Fault, ...] = (
    # Preparation
    _fault("late_preparation", "preparation", "Se pregătește prea târziu", "Prepares too late"),
    _fault("no_split_step", "preparation", "Lipsește săritura de pregătire (split step)", "No split step"),
    _fault("limited_shoulder_turn", "preparation", "Nu întoarce destul umerii", "Not enough shoulder turn"),
    _fault("arm_only_backswing", "preparation", "Duce doar brațul în spate, fără corp", "Takes only the arm back"),
    _fault("backswing_too_long", "preparation", "Pregătire prea amplă", "Backswing too long"),
    _fault("backswing_too_short", "preparation", "Pregătire prea scurtă", "Backswing too short"),
    _fault("backswing_wrong_height", "preparation", "Racheta prea sus sau prea jos la pregătire",
           "Racket too high or too low in the backswing", "racket"),
    _fault("free_hand_unused", "preparation", "Nu folosește mâna liberă", "Free hand not used"),
    _fault("swing_stops", "preparation", "Se oprește între pregătire și lovire", "Pause between backswing and swing"),
    # Footwork
    _fault("late_to_ball", "footwork", "Ajunge târziu la minge", "Late to the ball", "ball"),
    _fault("too_close_to_ball", "footwork", "Prea aproape de minge", "Too close to the ball", "ball"),
    _fault("too_far_from_ball", "footwork", "Prea departe de minge", "Too far from the ball", "ball"),
    _fault("no_adjusting_steps", "footwork", "Lipsesc pașii mici de ajustare", "No small adjusting steps"),
    _fault("feet_not_set", "footwork", "Picioarele nu sunt așezate la lovire", "Feet not set at contact"),
    _fault("wrong_stance", "footwork", "Poziție greșită a picioarelor", "Wrong stance"),
    _fault("narrow_base", "footwork", "Picioare prea apropiate", "Base too narrow"),
    _fault("knees_straight", "footwork", "Nu îndoaie genunchii", "Knees too straight"),
    _fault("no_leg_drive", "footwork", "Nu împinge din picioare", "No push from the legs"),
    _fault("no_weight_transfer", "footwork", "Nu duce greutatea în față", "Weight does not move forward"),
    # Body
    _fault("leaning_back", "body", "Se lasă pe spate", "Leans back"),
    _fault("leaning_sideways", "body", "Se înclină în lateral", "Leans sideways"),
    _fault("bending_at_waist", "body", "Se apleacă din talie", "Bends at the waist"),
    _fault("off_balance", "body", "Își pierde echilibrul", "Loses balance"),
    _fault("opens_too_early", "body", "Se deschide prea devreme", "Opens the body too early"),
    _fault("limited_rotation", "body", "Nu rotește corpul la lovire", "Body does not rotate through the shot"),
    _fault("over_rotation", "body", "Se rotește prea mult", "Rotates too much"),
    _fault("rises_too_early", "body", "Se ridică prea devreme", "Rises too early"),
    _fault("head_moves", "body", "Mișcă sau ridică capul la contact", "Head moves at contact"),
    _fault("eyes_off_ball", "body", "Nu privește mingea", "Eyes off the ball"),
    _fault("tense_body", "body", "Umeri sau corp încordat", "Tense shoulders or body"),
    # Contact
    _fault("contact_too_late", "contact", "Trebuie să lovească mai în față", "Contact too late, hit further in front"),
    _fault("contact_too_early", "contact", "Lovește prea în față", "Contact too far in front"),
    _fault("contact_cramped", "contact", "Contact prea aproape de corp", "Contact too close to the body"),
    _fault("contact_reaching", "contact", "Contact prea departe de corp", "Reaching for the ball"),
    _fault("contact_too_low", "contact", "Contact prea jos", "Contact too low"),
    _fault("contact_too_high", "contact", "Contact prea sus", "Contact too high"),
    _fault("off_centre_hit", "contact", "Nu lovește în centrul rachetei", "Off-centre hit", "ball"),
    _fault("face_too_open", "contact", "Racheta prea deschisă la contact", "Racket face too open", "racket"),
    _fault("face_too_closed", "contact", "Racheta prea închisă la contact", "Racket face too closed", "racket"),
    # Arm and racket
    _fault("wrong_grip", "arm_racket", "Priză nepotrivită", "Unsuitable grip", "hand"),
    _fault("grip_too_tight", "arm_racket", "Strânge prea tare racheta", "Grip too tight", "hand"),
    _fault("wrist_unstable", "arm_racket", "Încheietura nu e stabilă la contact", "Wrist not stable at contact", "racket"),
    _fault("wrist_overused", "arm_racket", "Lovește prea mult din încheietură", "Too much wrist", "racket"),
    _fault("arm_too_stiff", "arm_racket", "Braț prea rigid", "Arm too stiff"),
    _fault("elbow_too_close", "arm_racket", "Cotul lipit de corp", "Elbow too close to the body"),
    _fault("elbow_too_high", "arm_racket", "Cotul prea sus", "Elbow too high"),
    _fault("arm_only_swing", "arm_racket", "Lovește doar din braț", "Hits with the arm only"),
    _fault("no_racket_drop", "arm_racket", "Racheta nu coboară sub minge", "Racket does not drop below the ball",
           "racket", _SWING),
    _fault("no_low_to_high", "arm_racket", "Nu lovește de jos în sus", "No low-to-high path", "racket", _SWING),
    _fault("too_much_brush", "arm_racket", "Prea mult pe sub minge, fără forță înainte",
           "Too much brushing, not enough drive", "racket", _SWING),
    _fault("no_lag", "arm_racket", "Capul rachetei nu rămâne în urmă", "No racket lag", "racket", _SWING),
    _fault("swing_too_slow", "arm_racket", "Mișcare prea lentă sau ezitantă", "Swing too slow or hesitant"),
    _fault("swing_too_hard", "arm_racket", "Lovește prea tare, fără control", "Swings too hard, without control"),
    _fault("decelerates", "arm_racket", "Încetinește înainte de contact", "Slows down before contact"),
    # Finish
    _fault("short_follow_through", "finish", "Terminare prea scurtă", "Follow-through too short"),
    _fault("wrong_follow_through", "finish", "Terminare în direcție greșită", "Follow-through in the wrong direction"),
    _fault("no_extension", "finish", "Nu însoțește mingea spre țintă", "No extension through the ball"),
    _fault("finish_off_balance", "finish", "Nu rămâne stabil după lovitură", "Not stable after the shot"),
    _fault("no_recovery", "finish", "Nu revine în poziție", "No recovery"),
    # Backhand
    _fault("backhand_free_arm", "backhand", "Mâna nedominantă nu ajută (două mâini)",
           "Non-dominant arm passive (two-handed)"),
    _fault("backhand_hands_apart", "backhand", "Mâinile depărtate pe mâner (două mâini)",
           "Hands apart on the handle (two-handed)", "hand"),
    _fault("backhand_shoulder_opens", "backhand", "Umărul din față se deschide prea devreme",
           "Front shoulder opens too early"),
    _fault("backhand_bent_arm", "backhand", "Brațul îndoit la contact (o mână)", "Bent arm at contact (one-handed)"),
    _fault("backhand_no_counterbalance", "backhand", "Brațul liber nu rămâne în spate (o mână)",
           "Free arm does not stay back (one-handed)"),
    # Slice
    _fault("slice_chops_down", "slice", "Taie prea mult în jos", "Chops down too much", "racket"),
    _fault("slice_starts_low", "slice", "Racheta nu pornește de sus", "Racket does not start high", "racket"),
    _fault("slice_no_forward", "slice", "Nu împinge racheta înainte", "Racket does not move forward", "racket"),
    # Volley
    _fault("volley_big_swing", "volley", "Mișcare prea amplă la voleu", "Swings too much on the volley"),
    _fault("volley_no_step", "volley", "Nu pășește înainte", "No step forward"),
    _fault("volley_racket_drops", "volley", "Capul rachetei cade", "Racket head drops", "racket"),
    # Serve and smash
    _fault("toss_misplaced", "overhead", "Aruncare greșită a mingii", "Toss in the wrong place", "ball"),
    _fault("toss_arm_drops", "overhead", "Brațul de aruncare coboară prea repede", "Tossing arm drops too early"),
    _fault("no_trophy_position", "overhead", "Lipsește poziția de armare", "No trophy position"),
    _fault("overhead_low_contact", "overhead", "Nu lovește în punctul cel mai înalt", "Not hitting at full reach"),
    _fault("no_shoulder_tilt", "overhead", "Umerii nu se înclină la armare", "No shoulder tilt"),
    _fault("no_pronation", "overhead", "Lipsește rotația antebrațului (pronația)", "No pronation", "racket"),
    _fault("foot_fault", "overhead", "Calcă linia", "Foot fault"),
)
FAULT_BY_ID = {fault.id: fault for fault in FAULTS}


def faults_for(stroke_type: str) -> tuple[Fault, ...]:
    return tuple(fault for fault in FAULTS if stroke_type in fault.strokes)


def page_vocabulary() -> dict[str, Any]:
    """Everything the coach's page needs to draw its buttons."""
    return {
        "stroke_types": [{"id": key, "label": label} for key, label in STROKE_TYPES.items()],
        "groups": [{"id": key, "label": label, "strokes": strokes} for key, (label, strokes) in GROUPS.items()],
        "faults": [{k: v for k, v in asdict(fault).items() if k != "en"} for fault in FAULTS],
    }
