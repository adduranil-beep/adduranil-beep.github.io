# Skyways radio voice packs

All `.bin` packs hold short **machine-generated** speech clips. No clip is a recording or an
imitation of a real pilot, controller or other person, and every exchange is fictional
simulator radio, never a real clearance. VHF filtering, hiss and squelch are added at runtime.

| Packs | Model | Licence | Stock voices | Script |
|---|---|---|---|---|
| `pilot`, `tower`, `control`, `cabin` (English) | Kokoro-82M v0.19 (hexgrad) | Apache 2.0 | `am_michael`, `bm_george`, `af_sarah` | `build_voices.py` |
| `pilot-id`, `atc-id`, `cabin-id` (Indonesian) | Supertonic 3 (Supertone Inc.) | Open RAIL-M (model), MIT (code) | presets 6 and 3 | `build_voices_id.py` |

Only the generated audio is distributed here, not the model weights. The Open RAIL-M use
restrictions (for example: no impersonation, no deception) apply to use of the model.
Synthesis runs through sherpa-onnx (Apache 2.0).
