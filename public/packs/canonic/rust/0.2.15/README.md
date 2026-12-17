# Rust permissions 0.2.15

This release is in pack format 2 and requires Shield `>=0.87.0, <1.0.0`. Each
rule has one decision: the one it had in the Recommended profile. The Loose and
Strict profiles are gone, so the pack decides every request as the Recommended
profile did. The fixtures keep the Recommended cases.

Variables are now settings, with the same names and values: `cargo_executable`,
`rustc_executable`, `rustdoc_executable`, `rustfmt_executable`,
`rustup_executable`.

Running a Cargo build output, such as `target/debug/acme`, still asks. The Ask
now tells the agent to offer one session grant when it will run the same build
several times, for example for a QA suite and its cleanup. The
user reviews the whole batch once, and the grant ends with the conversation or
when it expires. No decision changes from 0.2.14.

## Grant a batch of QA runs

In a project with explicit access policy, the agent calls
`session_grant_propose` with one rule for each exact command:

```json
{
  "duration_seconds": 7200,
  "reason": "Run the Acme QA suite on one device, then clean up.",
  "changes": [
    {
      "kind": "rule_add",
      "rule": {
        "id": "qa-suite",
        "decision": "allow",
        "conditions": {
          "domain": "argv",
          "executable": "/workspace/acme/packages/testrun/target/debug/testrun",
          "arguments": {
            "kind": "exact",
            "values": [
              "--json",
              "suite",
              "run",
              "--root",
              "/tmp/acme-project",
              "--report-dir",
              "/tmp/acme-report"
            ]
          },
          "cwd": {
            "exact": {
              "root": "project"
            }
          }
        },
        "requirements": {
          "command_environment": {
            "RUST_MIN_STACK": {
              "exact": "16777216"
            },
            "TESTRUN_DATA_ROOT": {
              "exact": "/tmp/acme-qa"
            }
          }
        },
        "on_unmet": {
          "decision": "ask"
        }
      }
    },
    {
      "kind": "rule_add",
      "rule": {
        "id": "qa-disconnect",
        "decision": "allow",
        "conditions": {
          "domain": "argv",
          "executable": "/workspace/acme/packages/testrun/target/debug/testrun",
          "arguments": {
            "kind": "exact",
            "values": [
              "--json",
              "disconnect",
              "--target",
              "device:ACME"
            ]
          },
          "cwd": {
            "exact": {
              "root": "project"
            }
          }
        },
        "requirements": {
          "command_environment": {
            "RUST_MIN_STACK": {
              "exact": "16777216"
            },
            "TESTRUN_DATA_ROOT": {
              "exact": "/tmp/acme-qa"
            }
          }
        },
        "on_unmet": {
          "decision": "ask"
        }
      }
    },
    {
      "kind": "rule_add",
      "rule": {
        "id": "qa-manager-stop",
        "decision": "allow",
        "conditions": {
          "domain": "argv",
          "executable": "/workspace/acme/packages/testrun/target/debug/testrun",
          "arguments": {
            "kind": "exact",
            "values": [
              "--json",
              "manager",
              "stop"
            ]
          },
          "cwd": {
            "exact": {
              "root": "project"
            }
          }
        },
        "requirements": {
          "command_environment": {
            "RUST_MIN_STACK": {
              "exact": "16777216"
            },
            "TESTRUN_DATA_ROOT": {
              "exact": "/tmp/acme-qa"
            }
          }
        },
        "on_unmet": {
          "decision": "ask"
        }
      }
    }
  ]
}
```

After the user accepts, those three commands run without another prompt, with
or without `env` in front. Another binary, target, argument, folder or data
root still asks.

The grant names the binary by its path, not its contents, so a rebuild at that
path stays covered until the grant ends. Keep `duration_seconds` short and
revoke the grant when the batch is done.

In a project with legacy policy, the agent uses `scope` instead and adds
`executable_blake3` to each command, which needs Shield 0.86.0 or later. A
rebuilt binary then asks again. This form covers only commands without
environment assignments, so the commands above, which set `TESTRUN_DATA_ROOT`,
still ask each time.

See [0.2.14](../0.2.14/README.md) for the complete tool policy.

Regenerate with `npm run build:pack -- rust`.
Validate with `npm test -- --shield /absolute/path/to/shield tests/packs/rust/rust-output-grants.test.mjs`.
