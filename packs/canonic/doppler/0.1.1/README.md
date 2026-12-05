# canonic/doppler 0.1.1

Requires Shield `>=0.73.0, <1.0.0`. Literal assignments to these [CLI environment
variables](https://docs.doppler.com/docs/environment-based-configuration) require review in every profile:

- `DOPPLER_API_HOST` — Changes the host to which Doppler sends API requests.
- `DOPPLER_TOKEN` — Overrides the token used for Doppler API requests.
- `DOPPLER_CONFIG_DIR` — Changes the Doppler CLI configuration directory.
- `DOPPLER_CONFIG` — Selects a different Doppler configuration.
- `DOPPLER_PROJECT` — Selects a different Doppler project.

See [0.1.0](../0.1.0/README.md) for command and MCP coverage.
