# openclaw-roborun

An [OpenClaw](https://docs.openclaw.ai) plugin that lets your agent drive a robot running [Roborun](https://roborun.app):
walk and turn from plain-language prompts, change posture, stop, and look through the robot's camera.

Built and tested first on the **MimicVerse M3** humanoid (profile `mimicverse_m3`), where posture prompts run
MimicVerse's own controller (get up, gorilla, stand). It works with any Roborun body that serves the local API.

## Tools

| Tool | What it does |
| --- | --- |
| `robot_move` | `{prompt, duration_s?}`: plans the move from the camera on the Roborun API and walks it; waits for the result |
| `robot_posture` | `{posture: get_up \| gorilla \| stand}` |
| `robot_stop` | stops now, at any stage |
| `robot_status` | at rest or moving, and the last moves |
| `robot_camera` | the head camera, as an image |

The `roborun-robot` skill in `skills/` tells the agent how to use them safely (look, short moves, stop first).

## Install

On the robot, Roborun runs as usual (`roborun up ...`), serving its API on `127.0.0.1:8120`.

On the computer running OpenClaw, forward the robot's API if OpenClaw runs elsewhere:

```sh
ssh -N -L 8120:127.0.0.1:8120 <user>@<robot-address>
```

Then:

```sh
openclaw plugins install ./openclaw-roborun
openclaw skills install ./openclaw-roborun/skills/roborun-robot
openclaw plugins inspect roborun --runtime --json
```

Another address: set `plugins.entries.roborun.config.apiUrl`, or `ROBORUN_API=http://host:port`.

## Safety

Every move goes through Roborun's own limits and Stop. Keep the robot in sight; `robot_stop` always works.
