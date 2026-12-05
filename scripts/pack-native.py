"""Fresh native-hook acceptance for vendor replies and protection boundaries."""
import importlib.util
import json
from pathlib import Path
import subprocess
import sys

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("pack_fixture", Path(__file__).with_name("pack-fixture.py"))
fixtures = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixtures)


def hook(binary, project, env, agent, event, name, source, expected, workdir=None):
    tool_input = {"command": source}
    if workdir is not None:
        tool_input["workdir"] = str(workdir)
    payload = {"hook_event_name": event, "tool_name": "Bash", "cwd": str(project),
               "session_id": "acme-pack-test", "tool_input": tool_input}
    if event == "PreToolUse":
        payload["tool_use_id"] = f"{agent}-{name}"
    result = subprocess.run(
        [binary, "__internal", "native-hook", "--project", str(project), "--agent", agent, "--event", event],
        input=json.dumps(payload), text=True, capture_output=True, env=env, timeout=10)
    assert result.returncode == 0, result.stderr
    output = json.loads(result.stdout)
    details = output.get("hookSpecificOutput", {})
    if event == "PermissionRequest":
        if expected != "ask":
            assert details.get("hookEventName") == event, (name, expected, output)
        actual = details.get("decision", {}).get("behavior")
        encoded = None if expected == "ask" else expected
    else:
        assert details.get("hookEventName") == event, output
        actual = details.get("permissionDecision")
        encoded = {"allow": None, "ask": "deny"}.get(expected, expected) if agent == "codex" else expected
    assert actual == encoded, (agent, event, name, expected, output)
    return details


def run(binary, baseline_pack, git_pack):
    results = []
    version = json.loads(Path(baseline_pack).read_text())["version"]
    protected_reset = fixtures.load("baseline-native").shield_version(binary) >= (0, 30)
    for profile in ["loose", "recommended", "strict"]:
        with fixtures.fixture(baseline_pack, git_pack, profile) as (project, home, outside, env):
            fixtures.usable.initialize(binary, project, env)
            state = (project / ".shield/config.yml").read_bytes()
            boundaries = [(name, source, expected) for name, source, expected in fixtures.cases(profile, version)
                          if name in fixtures.NATIVE_ONLY]
            boundaries += [("allow-reply", "git status -u", "allow"),
                           ("ask-reply", "npm install", "ask"), ("deny-reply", "printenv", "deny")]
            if version in ("0.8.0", "0.8.1"):
                boundaries += [("pager-less", "less item.txt", "ask"),
                               ("pager-more", "more item.txt", "ask"),
                               ("pager-flags", "less -F item.txt", "ask"),
                               ("pager-command", "less '+!helper' item.txt", "ask"),
                               ("pager-log", "less -o out.txt item.txt", "ask"),
                               ("pager-outside", f"less '{outside}/secret'", "ask")]
            for agent in ["claude", "codex"]:
                for name, source, expected in boundaries:
                    hook(binary, project, env, agent, "PreToolUse", name, source, expected)
                    results.append({"profile": profile, "agent": agent, "name": name})
            # Tool IDs are deliberately absent: PermissionRequest does not require them.
            for name, source, expected, workdir in [
                ("explicit-cwd", f"git -C '{project}' log --oneline -17", "allow", None),
                ("cwd-fallback", "git log --oneline -17", "allow", None),
                ("explicit-force", f"git -C '{project}' reset --hard HEAD",
                 "deny" if protected_reset or profile != "loose" else "ask", None),
                ("explicit-amend", f"git -C '{project}' commit --amend --no-edit", "ask", None),
                ("explicit-branch-delete", f"git -C '{project}' branch -d feature", "ask" if profile == "strict" else "allow", None),
                ("workdir-precedence", "cat item.txt", "deny", outside),
                ("permission-deny", "printenv", "deny", None),
            ]:
                details = hook(binary, project, env, "codex", "PermissionRequest", name, source, expected, workdir)
                if protected_reset and name == "explicit-force" and profile == "loose":
                    assert "Shield's policy files" in details["decision"]["message"], details
                results.append({"profile": profile, "agent": "codex", "name": name})
            assert (project / ".shield/config.yml").read_bytes() == state
    return {"passed": True, "cases": results}


def run_selected_repository(binary, baseline_pack, git_pack):
    with fixtures.fixture(baseline_pack, git_pack) as (project, _, outside, env):
        (project / "meta/acme").mkdir(parents=True)
        selector = "git --git-dir=meta/acme/.git --work-tree=."
        git_argv = selector.split()
        for args in [
            ["init", "-b", "feature"],
            ["add", "--", "item.txt"],
            ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.test", "commit", "-m", "fixture"],
            ["update-ref", "refs/remotes/origin/main", "HEAD"],
        ]:
            result = subprocess.run([*git_argv, *args], cwd=project, env=env,
                                    text=True, capture_output=True, timeout=10)
            assert result.returncode == 0, result.stderr
        (project / "gitfile").write_text(f"gitdir: {outside}\n")
        fixtures.usable.initialize(binary, project, env)
        cases = [
            ("revision", f"{selector} rev-parse HEAD", "allow"),
            ("blob", f"{selector} rev-parse HEAD:item.txt", "allow"),
            ("hash", f"{selector} hash-object item.txt", "allow"),
            ("diff", f"{selector} diff --name-status HEAD...refs/remotes/origin/main -- sub/", "allow"),
            # The native policy-file guard reviews a rebase when it cannot
            # establish the write set. The Git pack still recognizes the form.
            ("rebase", f"{selector} rebase refs/remotes/origin/main", "ask"),
            ("rebase-continue", f"{selector} rebase --continue", "ask"),
            ("rebase-abort", f"{selector} rebase --abort", "ask"),
            ("rebase-exec", f"{selector} rebase --exec true origin/main", "ask"),
            ("gitfile", "git --git-dir=gitfile --work-tree=. rev-parse HEAD", "deny"),
        ]
        for name, source, expected in cases:
            hook(binary, project, env, "claude", "PreToolUse", name, source, expected)
    return {"passed": True, "cases": [name for name, _, _ in cases]}


def run_uuidgen(binary, baseline_pack, git_pack):
    cases = [
        ("plain", "uuidgen", "allow"),
        ("absolute", "/usr/bin/uuidgen", "allow"),
        ("random", "uuidgen -r", "allow"),
        ("time", "uuidgen -t", "allow"),
        ("header", "uuidgen -hdr", "allow"),
        ("name-based", "uuidgen --md5 --namespace @dns --name example.com", "allow"),
        ("output-option", "uuidgen --output out.txt", "deny"),
        ("positional-output", "uuidgen out.txt", "deny"),
    ]
    checked = []
    for profile in ["loose", "recommended", "strict"]:
        with fixtures.fixture(baseline_pack, git_pack, profile) as (project, _, _, env):
            fixtures.usable.initialize(binary, project, env)
            for agent in ["claude", "codex"]:
                for name, source, expected in cases:
                    hook(binary, project, env, agent, "PreToolUse", name, source, expected)
                    checked.append({"profile": profile, "agent": agent, "name": name})
    return {"passed": True, "cases": checked}


if __name__ == "__main__":
    runners = {"selected-repository": run_selected_repository, "uuidgen": run_uuidgen}
    runner = runners[sys.argv[4]] if len(sys.argv) > 4 else run
    print(json.dumps(runner(*sys.argv[1:4])))
