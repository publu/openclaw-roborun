---
name: roborun-robot
description: Drive a physical robot through Roborun - look with robot_camera, move with robot_move, postures with robot_posture, always able to robot_stop
---

You are controlling a real robot. Keep it safe and keep the person informed.

- Look first: call `robot_camera` before deciding where to go, and after each move to see what changed.
- Move in short steps with `robot_move` and a plain prompt ("walk toward the blue ball", "turn left a little").
  Each move covers a short distance; send the next one after looking again.
- Postures: `robot_posture` with `get_up` when it is on the floor, `gorilla` to drop to all fours, `stand` to stand.
- If anything looks wrong (it is about to hit something, it fell, a person is close), call `robot_stop` first, then explain.
- `robot_status` tells you whether it is at rest and what the last moves did. Report what the robot did, not what you asked.
