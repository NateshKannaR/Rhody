# RHODY 2.0 implementation order

1. Stabilize incident handling. The web recorder stores lat/lng but dispatch reads latitude/longitude. Both platforms can substitute test data. Isolate simulations, reject unqualified fixes, scope event history to authenticated riders.
2. Harden Express. Shared Mongo connections and TTL sessions already exist. Bound authentication traffic, restrict origins, validate sync input and separate public capabilities from ride identifiers. Review legacy HTML interpolation and guardian document scope before release.
3. Connect the empty web fuel handlers to the existing bike ledger. Use full-tank measurements and preserve historical service data.
4. Share a timestamp-driven replay between the public demo and authenticated analysis. Keep guest samples out of Room, Atlas and emergency workflows.
5. Validate with isolated API fixtures, browser tests and Android tests. Field validation, licensed 3D assets, encrypted storage migrations, multi-bike and group permissions need independent release checks.

Compose records through TripRecordingService, Room and CloudSyncManager. The web client uses global state, account caches and polling. Express runs as a Vercel function backed by Atlas. Avoid process-local state for durable consent or telemetry.
