// Copyright (c) 2025-2026 Oleg Ivanchenko
// SPDX-License-Identifier: GPL-3.0-or-later

package main

import (
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

// TestPageCreationClientUsesInventoriedBoundary keeps scripts from adding
// literal inserts outside the revisioned write boundary. The pagewrite
// package's Go scan covers typed store calls in scripts.
func TestPageCreationClientUsesInventoriedBoundary(t *testing.T) {
	root := filepath.Join("..", "..")
	const client = "scripts/create-page"
	blockComment := regexp.MustCompile(`(?s)/\*.*?\*/`)
	insert := regexp.MustCompile("(?is)\\b(?:insert(?:\\s+or\\s+\\w+)?|replace)\\s+into\\s+(?:[\"`\\[]?main[\"`\\]]?\\s*\\.\\s*)?[\"`\\[]?pages\\b")
	keep := func(rel string) bool {
		return strings.HasPrefix(rel, "scripts/") && !strings.HasSuffix(rel, "_test.go")
	}
	if err := walkRepoFiles(root, keep, func(path, rel string) error {
		data, readErr := os.ReadFile(path)
		if readErr != nil {
			return readErr
		}
		if insert.Match(blockComment.ReplaceAll(data, []byte(" "))) {
			t.Errorf("%s inserts pages directly; use the revisioned page-write boundary", rel)
		}
		return nil
	}); err != nil {
		t.Fatal(err)
	}
	inventory, err := os.ReadFile(filepath.Join(root, "docs", "page-writes.md"))
	if err != nil {
		t.Fatal(err)
	}
	for _, line := range strings.Split(string(inventory), "\n") {
		if strings.HasPrefix(line, "|") && strings.Contains(line, client) {
			return
		}
	}
	t.Error("writer inventory must list the standalone page-create REST client")
}
