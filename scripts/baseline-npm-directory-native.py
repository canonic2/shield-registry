"""Check npm selectors in Claude's native hook without running submitted scripts."""
import importlib.util
import json
from pathlib import Path
from shlex import quote
import sys

sys.dont_write_bytecode = True
spec = importlib.util.spec_from_file_location("pack_native", Path(__file__).with_name("pack-native.py"))
native = importlib.util.module_from_spec(spec)
spec.loader.exec_module(native)


def run(binary, baseline, git, node):
    checked = []
    failures = []
    for profile in ["loose", "recommended", "strict"]:
        for use_node in [False, True]:
            with native.fixtures.fixture(baseline, git, profile) as (project, _, outside, env):
                approved = project.parent / "approved checkout"
                approved.mkdir()
                (project / "nested").mkdir()
                for folder in [approved, project / "nested", outside]:
                    (folder / "package.json").write_text('{"scripts":{"test":"node --test","build":"node build.mjs"}}')
                (project / "escape-dir").symlink_to(outside, target_is_directory=True)
                config_path = project / ".shield/config.yml"
                config = json.loads(config_path.read_text())
                config["access_paths"] = {"read": [], "write": [str(approved)]}
                if use_node:
                    contents = Path(node).read_bytes()
                    (project / ".shield/node.yml").write_bytes(contents)
                    config["packs"].append({"id": "canonic/node", "version": json.loads(contents)["version"],
                                            "profile": profile, "path": "node.yml"})
                config_path.write_text(json.dumps(config))
                native.fixtures.usable.initialize(binary, project, env)
                local = "allow" if use_node and profile != "strict" else "ask"
                target = quote(str(approved))
                unapproved = quote(str(outside))
                cases = [
                    ("cd-test", f"cd {target} && npm test -- --shield ./shield scripts/example.test.mjs", local),
                    ("prefix-test", f"npm --prefix {target} test -- --shield ./shield scripts/example.test.mjs", local),
                    ("prefix-equals", f"npm --prefix={target} test", local),
                    ("prefix-after-command", f"npm test --prefix {target}", local),
                    ("cd-build", f"cd {target} && npm run build", local),
                    ("short-prefix-build", f"npm -C {target} run build", local),
                    ("relative-prefix", "npm --prefix nested test", local),
                    ("outside", f"npm --prefix {unapproved} test", "deny"),
                    ("linked-outside", "npm --prefix escape-dir test", "deny"),
                    ("missing-value", "npm --prefix", "deny"),
                    ("empty-value", "npm --prefix= test", "deny"),
                    ("repeated-prefix", f"npm --prefix {target} --prefix nested test", "deny"),
                    ("mixed-prefixes", "npm --prefix nested -C .. test", "deny"),
                    ("trailing-prefix", f"npm -C {target} run build --prefix {unapproved}", "deny"),
                    ("script-arguments", f"npm --prefix {target} test -- --prefix nested", local),
                ]
                for name, source, expected in cases:
                    location = {"name": name, "profile": profile, "node": use_node}
                    try:
                        native.hook(binary, project, env, "claude", "PreToolUse", name, source, expected)
                    except AssertionError as error:
                        context = error.args[0]
                        if not isinstance(context, tuple) or len(context) != 5:
                            raise
                        output = context[-1]["hookSpecificOutput"]
                        failures.append({**location, "expected": expected, "actual": output.get("permissionDecision")})
                    checked.append(location)
    assert not failures, json.dumps(failures, indent=2)
    return checked


if __name__ == "__main__":
    print(json.dumps(run(*sys.argv[1:])))
