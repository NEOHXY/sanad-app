# Hook: post-edit-server-test

Runs the server test suite after the Kiro agent writes any file.

## What it does

After every `write` tool call, runs:

```
npm --prefix server test
```

This runs `node --test test/*.test.js` from the `server/` folder. If a test fails, the output appears as a warning in the chat. The agent's write is not blocked.

## Where it is configured

The hook lives in `.kiro/agents/sanad-default.json`, using the `postToolUse` trigger and the `write` matcher. This is the format Kiro reads for agent-level hooks.

```json
{
  "hooks": {
    "postToolUse": [
      {
        "matcher": "write",
        "command": "npm --prefix server test"
      }
    ]
  }
}
```

## Note on path filtering

The `write` matcher fires on every file write, not only files under `server/`. The test command is fast (a few seconds with `node --test`) so running it after every edit is acceptable. If the team wants to filter to `server/` only, replace the command with a shell one-liner that checks the path from stdin, for example on Unix:

```bash
node -e "
  let d=''; process.stdin.on('data',c=>d+=c).on('end',()=>{
    const p=JSON.parse(d).tool_input?.path||'';
    if(p.includes('/server/')) require('child_process').execSync('npm --prefix server test',{stdio:'inherit'});
  })
"
```

This is not set up today because the build machine is Windows. TODO decide if path filtering is needed.

## Trigger

`postToolUse` — fires after the tool runs, so the file is already written. Exit code 0: success (output not shown). Any other exit code: warning shown to the user; the write is not rolled back.
