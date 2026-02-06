import { definePlugin } from "@utils/plugins";
import { findByProps } from "@webpack";
import { FluxDispatcher } from "@webpack/common";

// Types for Discord Stores (simplified)
interface Quest {
    id: string;
    config: {
        expiresAt: string;
        messages: { questName: string };
        application: { id: string; name: string };
        taskConfig?: TaskConfig;
        taskConfigV2?: TaskConfig;
    };
    userStatus: {
        enrolledAt: string;
        completedAt: string;
        progress: Record<string, { value: number }>;
    };
}

interface TaskConfig {
    tasks: Record<string, { target: number }>;
}

let running = false;

const supportedTasks = ["WATCH_VIDEO", "PLAY_ON_DESKTOP", "STREAM_ON_DESKTOP", "PLAY_ACTIVITY", "WATCH_VIDEO_ON_MOBILE"];

// Webpack Modules
const ApplicationStreamingStore = findByProps("getStreamerActiveStreamMetadata");
const RunningGameStore = findByProps("getRunningGames");
const QuestsStore = findByProps("getQuest");
const api = findByProps("get", "post", "put", "delete");

// Helpers
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

async function completeVideoQuest(quest: Quest, taskName: string, secondsNeeded: number, secondsDone: number) {
    console.log(`%c[Quest Helper] Starting Video Quest: ${quest.config.messages.questName}`, "color: yellow");

    const maxFuture = 10, speed = 7, interval = 1;
    const enrolledAt = new Date(quest.userStatus.enrolledAt).getTime();

    while (secondsDone < secondsNeeded && running) {
        const maxAllowed = Math.floor((Date.now() - enrolledAt) / 1000) + maxFuture;
        const diff = maxAllowed - secondsDone;
        const timestamp = secondsDone + speed;

        if (diff >= speed) {
            try {
                const res = await api.post({
                    url: `/quests/${quest.id}/video-progress`,
                    body: { timestamp: Math.min(secondsNeeded, timestamp + Math.random()) }
                });

                if (res.body.completed_at != null) {
                    console.log(`%c[Quest Helper] Video Quest Completed!`, "color: green");
                    return;
                }
            } catch (e) {
                console.error("API Error", e);
            }
            secondsDone = Math.min(secondsNeeded, timestamp);
        }

        await sleep(interval * 1000);
    }

    if (running) {
        try {
            await api.post({ url: `/quests/${quest.id}/video-progress`, body: { timestamp: secondsNeeded } });
            console.log(`%c[Quest Helper] Video Quest Finished.`, "color: green");
        } catch (e) { }
    }
}

async function completePlayDesktopQuest(quest: Quest, applicationId: string, applicationName: string, secondsNeeded: number) {
    console.log(`%c[Quest Helper] Starting Play Desktop Quest: ${applicationName}`, "color: yellow");

    return new Promise<void>(async (resolve) => {
        const res = await api.get({ url: `/applications/public?application_ids=${applicationId}` });
        const appData = res.body[0];
        const exeName = appData.executables.find((x: any) => x.os === "win32").name.replace(">", "");
        const pid = Math.floor(Math.random() * 30000) + 1000;

        const fakeGame = {
            cmdLine: `C:\\Program Files\\${appData.name}\\${exeName}`,
            exeName,
            exePath: `c:/program files/${appData.name.toLowerCase()}/${exeName}`,
            hidden: false,
            isLauncher: false,
            id: applicationId,
            name: appData.name,
            pid: pid,
            pidPath: [pid],
            processName: appData.name,
            start: Date.now(),
        };

        const realGetRunningGames = RunningGameStore.getRunningGames;
        const realGetGameForPID = RunningGameStore.getGameForPID;
        const realGames = RunningGameStore.getRunningGames();
        const fakeGames = [fakeGame];

        RunningGameStore.getRunningGames = () => fakeGames;
        RunningGameStore.getGameForPID = (pid: number) => fakeGames.find((x: any) => x.pid === pid);

        FluxDispatcher.dispatch({ type: "RUNNING_GAMES_CHANGE", removed: realGames, added: [fakeGame], games: fakeGames });

        const cleanup = () => {
            // Restore original functions
            if (RunningGameStore.getRunningGames === fakeGames) { // Check if we are still the ones hooking it
                RunningGameStore.getRunningGames = realGetRunningGames;
                RunningGameStore.getGameForPID = realGetGameForPID;
                FluxDispatcher.dispatch({ type: "RUNNING_GAMES_CHANGE", removed: [fakeGame], added: [], games: [] });
            }
            FluxDispatcher.unsubscribe("QUESTS_SEND_HEARTBEAT_SUCCESS", onHeartbeat);
        };

        const onHeartbeat = (data: any) => {
            if (!running) {
                cleanup();
                resolve();
                return;
            }
            let progress = Math.floor(data.userStatus.progress.PLAY_ON_DESKTOP.value);
            console.log(`[Quest Helper] Progress: ${progress}/${secondsNeeded}`);

            if (progress >= secondsNeeded) {
                console.log(`%c[Quest Helper] Desktop Quest Completed!`, "color: green");
                cleanup();
                resolve();
            }
        };

        FluxDispatcher.subscribe("QUESTS_SEND_HEARTBEAT_SUCCESS", onHeartbeat);
        console.log("Spoofing game... waiting for heartbeat updates.");

        // Safety timeout catch if user stops plugin
        const checkInterval = setInterval(() => {
            if (!running) {
                clearInterval(checkInterval);
                cleanup();
                resolve();
            }
        }, 1000);
    });
}


async function runQuests() {
    if (!QuestsStore || !api) {
        console.error("[Quest Helper] Could not find required Discord stores.");
        return;
    }

    const quests = [...QuestsStore.quests.values()].filter((x: Quest) =>
        x.userStatus?.enrolledAt &&
        !x.userStatus?.completedAt &&
        new Date(x.config.expiresAt).getTime() > Date.now() &&
        supportedTasks.find(y => Object.keys((x.config.taskConfig ?? x.config.taskConfigV2!).tasks).includes(y))
    );

    if (quests.length === 0) {
        console.log("%c[Quest Helper] No eligible uncompleted quests found.", "color: orange");
        return;
    }

    console.log(`%c[Quest Helper] Found ${quests.length} quest(s) to complete.`, "color: cyan");

    for (const quest of quests) {
        if (!running) break;

        const applicationId = quest.config.application.id;
        const applicationName = quest.config.application.name;
        const taskConfig = quest.config.taskConfig ?? quest.config.taskConfigV2!;
        const taskName = supportedTasks.find(x => taskConfig.tasks[x] != null)!;
        const secondsNeeded = taskConfig.tasks[taskName].target;
        let secondsDone = quest.userStatus?.progress?.[taskName]?.value ?? 0;

        try {
            if (taskName === "WATCH_VIDEO" || taskName === "WATCH_VIDEO_ON_MOBILE") {
                await completeVideoQuest(quest, taskName, secondsNeeded, secondsDone);
            } else if (taskName === "PLAY_ON_DESKTOP") {
                await completePlayDesktopQuest(quest, applicationId, applicationName, secondsNeeded);
            }
            // Add other task types as needed implementing similar logic
        } catch (err) {
            console.error(`[Quest Helper] Error doing quest ${quest.config.messages.questName}:`, err);
        }

        await sleep(2000);
    }

    if (running) {
        console.log("%c[Quest Helper] All jobs finished.", "color: #7289da; font-weight: bold; font-size: 16px;");
        running = false; // Self-stop
    }
}

export default definePlugin({
    name: "QuestHelper",
    description: "Automates Discord quests sequentially",
    authors: [{ name: "Antigravity", id: 0n }], // Placeholder ID
    start() {
        console.log("Starting Quest Helper");
        running = true;
        runQuests();
    },
    stop() {
        console.log("Stopping Quest Helper");
        running = false;
    }
});
