// SPDX-License-Identifier: GPL-3.0-or-later

// Command build bundles the cairn library for one host into dist/cairn.<host>.js with esbuild's
// Go API. The entry is src/index.ts; src/host.ts pulls in hosts/cairn.<host>.js, so each bundle
// carries exactly one host ABI. Usage: go run ./tools/build [host]  (default wpmu).
package main

import (
	"fmt"
	"os"
	"path/filepath"
	"regexp"

	"github.com/evanw/esbuild/pkg/api"
)

func main() {
	host := "wpmu"
	if len(os.Args) > 1 {
		host = os.Args[1]
	}
	if !regexp.MustCompile(`^[a-z0-9]+$`).MatchString(host) {
		fmt.Fprintf(os.Stderr, "build: bad host %q\n", host)
		os.Exit(2)
	}
	if _, err := os.Stat("hosts/cairn." + host + ".js"); err != nil {
		fmt.Fprintf(os.Stderr, "build: no ABI file for host %q: %v\n", host, err)
		os.Exit(2)
	}
	// The host seam: src/host.ts re-exports from hosts/cairn.<host>.js. Redirect it per build.
	r := api.Build(api.BuildOptions{
		EntryPoints:   []string{"src/index.ts"},
		Outfile:       "dist/cairn." + host + ".js",
		Bundle:        true,
		Format:        api.FormatESModule,
		Target:        api.ES2020,
		Write:         true,
		LegalComments: api.LegalCommentsNone,
		Plugins:       []api.Plugin{hostPlugin(host)},
		Banner: map[string]string{"js": "// SPDX-License-Identifier: GPL-3.0-or-later\n" +
			"// cairn " + host + ": the cairn UI library for " + host + " (built from src/ and hosts/cairn." + host + ".js; do not edit)."},
	})
	for _, m := range append(r.Errors, r.Warnings...) {
		loc := ""
		if m.Location != nil {
			loc = fmt.Sprintf("%s:%d: ", m.Location.File, m.Location.Line)
		}
		fmt.Fprintln(os.Stderr, loc+m.Text)
	}
	if len(r.Errors) > 0 {
		os.Exit(1)
	}
}

// hostPlugin resolves the host seam (src/host.ts) to the chosen ABI file.
func hostPlugin(host string) api.Plugin {
	return api.Plugin{
		Name: "host-seam",
		Setup: func(b api.PluginBuild) {
			b.OnResolve(api.OnResolveOptions{Filter: `(^|/)host$`}, func(args api.OnResolveArgs) (api.OnResolveResult, error) {
				abs, err := filepath.Abs("hosts/cairn." + host + ".js")
				if err != nil {
					return api.OnResolveResult{}, err
				}
				return api.OnResolveResult{Path: abs}, nil
			})
		},
	}
}
