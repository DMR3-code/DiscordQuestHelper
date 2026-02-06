# Discord Quest Helper (Vencord Compatible)

This script automates Discord quests sequentially.
> **Note**: This is a fork of [aamiaa/204cd9d42013ded9faf646fae7f89fbb](https://gist.github.com/aamiaa/204cd9d42013ded9faf646fae7f89fbb).

## How to use with Vencord

1. **Open Vencord Settings**:
    - Go to Discord Settings -> `Vencord` -> `Plugins`.
    - Search for `UserScript` and enable it if not already enabled.

2. **Add the Script**:
    - Click on the `Open Plugins Folder` (or UserScripts folder) button in the Vencord settings (usually typically found under the UserScript plugin settings or the main Vencord tab).
    - Alternative: You can simply paste the content of `quest_script.js` directly into the Discord Console (Ctrl+Shift+I -> Console) for a one-time run.
    - If using the UserScript plugin:
        - Copy the `quest_script.js` file from this folder to your Vencord UserScripts directory.
        - Vencord should load it automatically (you might need to restart Discord (Ctrl+R)).

## Features

- **Sequential Execution**: Runs quests one by one, ensuring no conflicts.
- **Auto-Detection**: Finds all enrolled, uncompleted quests.
- **Supports**:
  - Watch Video (Spoofs progress)
  - Play on Desktop (Spoofs running game)
  - Stream on Desktop (Spoofs stream metadata)
  - Play Activity (Spoofs activity heartbeat)

## Notes

- For "Stream on Desktop", you must be in a Voice Channel with at least one other person (or an alt account) into order for the heartbeat to count.
- The script prints progress to the Console (Ctrl+Shift+I).
