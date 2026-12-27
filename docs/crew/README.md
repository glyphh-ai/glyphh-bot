# Crew voice and identity

## A 30-second demo

1. Open The Crew and select **Voice demo** above the chat. This plays local scripted lines using the current crew order and voice settings. It makes no model request, starts no Git turn and saves no chat.
2. Follow the highlighted portrait, name and **Speaking** label. In the default lineup, Juno is bright and quick, Dex is clipped, Rio is measured, Koda is low and dry, and Mika is high and steady.
3. Replay, then hit **Escape** while Dex speaks. The light should clear and Rio should stay silent. Repeat with **Stop**. To test speech interruption, enable hands-free before starting the demo, preferably with headphones. Talk over a bot. The mic closes on interruption and discards the clip. Start it again to give a new instruction.

## What shipped and what remains

| Promise | Delivered | Evidence and limits |
| --- | --- | --- |
| One family with recognizable speakers | Shared ink-and-white cats, stable accents, larger labels and coordinated pitch, pace and inflection | Checked the five default bots. Edited voices and unusually high or low global settings may sound closer together. |
| Highlight the actual speaker | The playing event binds the bot, room and message. Waiting, stopping or ending playback clears the highlight. | One playback owner. Historical messages from the same bot stay dark. The Electron demo recorded zero mismatches. |
| Fast, orderly handoffs | A second chat or preview cannot take over a running conversation. No extra end pause. | In a muted Electron window, the four gaps from ended to playing were 51, 50, 64 and 57 ms, with zero overlaps. These are local playback timings. Live model generation and Git review add latency. |
| Stop the whole sequence | Stop, Escape and a mic tap during speech cancel the sequence. Hands-free also detects sustained sound. | Stop took 11 ms, Escape 10 ms and a synthetic speech input 243 ms. Each test interrupted the first voice and checked for a paused playhead, an empty speaker state, no busy room and no next track after 800 ms. Timings include polling. They exclude hardware buffering. |
| Identify voices by ear | Local reference and blind recordings below | Model listening only. Human validation remains open. |

**Scope of cancellation.** The app rejects late speech, ignores late agent results, requests agent cancellation and skips future turns. It cannot undo an external action or a Git operation already in progress. Hands-free uses three consecutive 50 ms frames above 1.5 times the configured amplitude threshold during playback. Noise or speaker echo may trigger it. It cannot distinguish multiple people or attribute overlapping input. Stop and Escape are the reliable alternatives in a noisy room.

## Listening check

Play [the reference lineup](lineup.wav) in order **Juno, Dex, Rio, Koda, Mika**. Then play [ten shuffled clips](blind.wav) without looking at the screen. Write down a name per clip before opening the key. Each speaker appears twice. All lines were synthesized locally, without spoken names.

I compared the audio to the labeled references before revealing the randomized keys. The first pass scored 3/5, swapping Mika and Juno. After separating their pitch and pacing, a new shuffle scored 5/5. A repeated-line sample with replacement scored 10/10 but omitted Juno. The balanced ten-phrase check scored 10/10. These small model trials show the voices are distinguishable under controlled conditions. They do not establish human recognition rates.

<details><summary>Answer key for the balanced check</summary>

Dex, Mika, Koda, Juno, Juno, Rio, Rio, Dex, Koda, Mika.

</details>

## Rules applied

- Give a person control over competing speech. Stop ends the sequence. Muting silences output while text work continues. W3C discusses screen-reader interference and independently controllable sound in [Audio Control](https://www.w3.org/WAI/WCAG22/Understanding/audio-control.html). [Interruptions](https://www.w3.org/WAI/WCAG22/Understanding/interruptions.html) is an AAA criterion. This review is not a conformance audit.
- Prefer one bot voice at a time. On interruption, discard remaining prompts rather than resuming the queue. This follows the interaction model in [VoiceXML 2.0 §4.1.5](https://www.w3.org/TR/voicexml20/#dml4.1.5). The amplitude threshold and timing are local implementation choices.
- Pair color with a name, portrait and visible state. Keep identity legible with motion reduced. The five accent names against active message backgrounds have calculated contrast of at least 8.0 to 1, above the normal-text minimum of 4.5 to 1. See [Use of Color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html) and [Contrast Minimum](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html).
- Announce changes once through a polite status region without moving focus or reading every streamed token. See [ARIA status](https://www.w3.org/TR/wai-aria-1.2/#status) and [Status Messages](https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html).

## Remaining tests

- Run the balanced listening check with people using speakers and headphones. Record confused pairs and repeat with varied pitch and speed settings.
- Test soft talkers, room noise, speaker echo, two people speaking together, Bluetooth delay and a real mic during a handoff. Log false stops and missed interruptions.
- Check VoiceOver with bot speech on and muted, keyboard focus after Stop, reduced motion, narrow panels and long names.
- Interrupt long live provider runs, permission prompts and PR review in a disposable workspace. Automated tests cover cancellation with simulated providers, including late success and delayed branch creation.

The build, TypeScript checks and all 81 tests passed with the local voice integration test enabled. The Electron demo used a temporary profile, muted audio output and a simulated microphone. Unrelated ideas remain parked.
