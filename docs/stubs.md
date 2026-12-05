# Stubs and UNSUPPORTED

A port must provide every name in the ABI and in the library's interface. A port that cannot
do something provides a stub for it, never a missing name. The rule is the cairn section of
the GMCP+ package specification (SPEC.3.PACKAGE.md, section 3.2.10, "Stubs").

Two kinds of stub:

1. **Raising stubs** are for calls that return a value or change state a package reads back.
   They throw `UNSUPPORTED`, with `code` (`"UNSUPPORTED"`), `name` (the cairn name) and
   `feature` (the feature set).
2. **Degrading stubs** are for visual effects, such as animations and sound cues. They do
   nothing and return a no-op handle. The client reports the stub under section 3.3.11 with
   reason `not_implemented`.

A port with a raising stub in a feature set does not claim that feature set.

Implementation status: the wpmu host provides every entry. Stubs apply to other hosts.
