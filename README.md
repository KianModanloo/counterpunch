# Counterpunch

An offline, first-person arcade boxing game against Blaze.

## Launch

Run `python3 play.py` in this folder and leave the terminal open while you play. The launcher opens a local page in your browser. Press Ctrl+C in that terminal to stop the server. Python 3.9 or later and a current browser with WebGL are recommended.

## Standing camera setup

1. Camera setup opens when you launch the app. Allow camera access, or select **Keyboard** to play without the camera. Stand back so the camera can see your head, elbows and waist. Keep the area around you clear.
2. Hold both fists beside your cheeks for a moment. The app measures your standing position, shoulder width and guard. Check that L follows your left hand and R follows your right. **Swap L/R** reverses the preview, punches and slips.
3. On **Test your moves**, try a hook, an uppercut and a jab. Open both hands, keeping your fingers in view. Look for **Blocking**. Practicing here does not affect the fight.
4. Choose the difficulty and select **Start fight**. The same calibration lasts through pauses, rounds and rematches. If tracking drops, return to guard to continue. To measure a new stance, use **Recenter** on the setup screen. Reloading the app starts a new calibration.

## Controls

Use short, controlled shadowboxing motions. The name of each registered punch appears on the side of the screen that threw it. Retract your hand between punches.

| Move | Webcam | Keyboard (left / right) |
|---|---|---|
| Jab | Punch toward the lens with your elbow behind your fist. | J / K |
| Hook | Sweep inward with your elbow bent and out to the side. A short arc works too. | U / I |
| Uppercut | Start with one fist low and swing it upward with your elbow bent. | N / M |
| Block | Show both open palms to the camera. Close your hands to return to guard. | Space |
| Slip | Move your head to either side of your starting position. | A / D |

In keyboard mode the on-screen buttons work too. Press P to pause or resume.

## Fight

Watch Blaze’s shoulders, elbows and gloves to read the swing. He throws single punches on Easy and can chain up to two punches on Normal or three on Hard. He alternates hands during a combination and can follow up after you block.

Slip to either side just before impact to break the combination and earn a brief counterattack window. Return to center between slips. If you stay leaned over, Blaze adjusts his aim. Blocking reduces damage from all three punches.

Alternate hands to build a combo. Blaze can block or slip to either side. Changes in his face reflect his health at 80, 60, 40 and 20 HP. Knock him out or have more health left after three one-minute rounds. Fighters regain up to 15 HP between rounds.

## Privacy and troubleshooting

MediaPipe Pose and Hands run locally and estimate your body and finger positions. The game classifies strikes from the trajectories of your wrists, elbow motion and estimated depth. A single camera can confuse punches when arms overlap or a hand leaves the frame. Blaze uses programmed reactions. The game does not record, upload, or store video. Choosing Keyboard, exiting or finishing a match releases the camera.

If finger tracking fails to load, hold both fists close together in front of your face to block. If the preview is blank, check browser permissions and close other camera apps. If movements aren't registering, improve lighting, step back so your elbows remain visible and select Recenter.

## Testing

Run `node tests/boxing.cjs` from the project folder to check simulated punches, recovery, blocking and Blaze’s combinations. Use **Test your moves** on the opening screen to check recognition with your webcam.

## Included software

MediaPipe Pose 0.5.1675469404 and MediaPipe Hands 0.4.1675469240 are bundled with their models and Apache 2.0 licenses in pose/ and hands/. The game can switch to the lite model on slower devices. Barlow Condensed and Press Start 2P are bundled in art/ with their font licenses.
