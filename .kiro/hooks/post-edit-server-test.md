# Hook: post-edit-server-test

Runs the server test suite after the Kiro agent writes any file.

## What it does

After every `write` tool call, runs:

```
npm --prefix server test
```

This runs `node --test` over the test folders listed in `server/package.json`. If a test fails, the output appears as a warning in the chat. The agent's write is not blocked.

## Where it is configured

Two files carry the same hook:

- `.kiro/hooks/post-edit-server-test.json`: the standalone hook in Kiro's current format (`version: v1`, trigger `PostToolUse`, matcher `write`, action type `command`). Kiro loads it from `.kiro/hooks/` when a session starts. Format: [kiro.dev/docs/hooks](https://kiro.dev/docs/hooks/).
- `.kiro/agents/sanad-default.json`: the older agent-level form (`postToolUse`), kept so an agent profile that loads it behaves the same.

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

Path filtering is not set up. The suite takes a few seconds.

## Trigger

`postToolUse` — fires after the tool runs, so the file is already written. Exit code 0: success (output not shown). Any other exit code: warning shown to the user; the write is not rolled back.
