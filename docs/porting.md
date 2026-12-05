# Porting cairn

To run cairn on a new host:

1. Write `hosts/cairn.<host>.js` exporting `abi` with the shape in [abi.md](abi.md). Every
   entry must exist; a host that cannot do something provides a stub ([stubs.md](stubs.md)).
2. Point `src/host.ts` at the new file, or give the build a second host name.
3. Build: `go run ./tools/build <host>` writes `dist/cairn.<host>.js`.
4. Run the smoke test against the new bundle, and add the host's checks.

Nothing in `src/` changes for a port. If it seems to need to, the ABI is wrong, and the
contract in abi.md is what changes first.
