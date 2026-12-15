// The QuickJS harness is its own module, so the cairn-js module keeps its dependencies unchanged.
module github.com/waypointmu/cairn-js/tests/qjs

go 1.27

require (
	github.com/evanw/esbuild v0.28.2
	github.com/go-quickjs/go-quickjs v0.48.0
)

require (
	github.com/go-quickjs/go-intl v0.11.0 // indirect
	github.com/klauspost/compress v1.20.5 // indirect
	golang.org/x/sys v0.49.0 // indirect
)

replace github.com/go-quickjs/go-quickjs => github.com/itsnotyoutoday/go-quickjs v0.0.0-20261215172623-78a207193993
