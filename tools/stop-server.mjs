import { execSync } from 'node:child_process';

const port = Number (process.env.PORT || 8080);

function Run (command) {
    try {
        return execSync (command, { encoding : 'utf8', stdio : ['ignore', 'pipe', 'ignore'] });
    } catch (error) {
        return '';
    }
}

const netstat = Run ('netstat -ano -p tcp');
const lines = netstat.split (/\r?\n/);
const pids = new Set ();
for (const line of lines) {
    const parts = line.trim ().split (/\s+/);
    if (parts.length < 5) {
        continue;
    }
    const localAddress = parts[1];
    const state = parts[3];
    const pid = parts[4];
    if (localAddress.endsWith (`:${port}`) && state === 'LISTENING') {
        pids.add (pid);
    }
}

if (pids.size === 0) {
    console.log (`No server is listening on port ${port}.`);
} else {
    for (const pid of pids) {
        Run (`taskkill /PID ${pid} /F`);
        console.log (`Stopped process ${pid} on port ${port}.`);
    }
}
