#!/usr/bin/env python3
"""
tracker-extract-json.py — Extract personal tracker entries as structured JSON/CSV/TSV.

Scans the vault for markdown files matching a given tag (or multiple tags),
parses YAML frontmatter, and outputs normalised entries. Handles:

  * Dynamic folder discovery (no hardcoded paths — auto-detects tracker dirs)
  * YAML sexagesimal time fix (12:50 → 790 by PyYAML is reversed)
  * Entry/doc exclusion filter (skips Class/, templates, dashboards by default)
  * CSV/TSV export mode (--format csv|tsv|json, default json)
  * Multi-tag batch extraction (--tags tag1,tag2,tag3)
  * Relative time filtering (--last-days N, --last-entries N)
  * Schema completeness checking (--check-completeness)

Usage:
    tracker-extract-json.py <tag>
    tracker-extract-json.py --tags tag1,tag2,tag3
    tracker-extract-json.py type/nicotine-log --format csv
    tracker-extract-json.py type/nicotine-log --last-days 7
    tracker-extract-json.py type/nicotine-log --check-completeness

Requires: python3, PyYAML (falls back to manual parser).
"""

import argparse
import csv
import io
import json
import os
import re
import sys
from datetime import datetime, timedelta

VAULT_ROOT = os.path.expanduser("~/vaults/baphled")

PATTERN_DIR_EXCLUDE = re.compile(r'(?:^|/)(?:Class|templates?|node_modules|\.obsidian|\.git|obsidian-tracker-engine)(?:/|$)', re.IGNORECASE)
PATTERN_FILE_EXCLUDE = re.compile(r'(?:template|dashboard)', re.IGNORECASE)

TIME_FIELD_PATTERN = re.compile(r'^.*_time$|^time$', re.IGNORECASE)


def load_yaml(text):
    """Parse YAML frontmatter. Tries PyYAML, falls back to manual parser."""
    try:
        import yaml
        result = yaml.safe_load(text)
        return result if result is not None else {}
    except Exception:
        return parse_yaml_manual(text)


def parse_yaml_manual(text):
    """Minimal YAML parser for frontmatter blocks (fallback when PyYAML unavailable)."""
    data = {}
    for line in text.strip().splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith('#'):
            continue
        if ':' not in stripped:
            continue
        key, _, value = stripped.partition(':')
        key = key.strip()
        value = value.strip()
        if value.startswith('[') and value.endswith(']'):
            inner = value[1:-1].strip()
            if inner:
                data[key] = [item.strip().strip('"\'') for item in inner.split(',')]
            else:
                data[key] = []
        elif value.startswith('"') and value.endswith('"'):
            data[key] = value[1:-1]
        elif value.startswith("'") and value.endswith("'"):
            data[key] = value[1:-1]
        else:
            try:
                data[key] = int(value)
            except ValueError:
                try:
                    data[key] = float(value)
                except ValueError:
                    data[key] = value
    return data


def fix_sexagesimal_time(field_name, value):
    """Reverse YAML 1.1 sexagesimal corruption for time fields.

    PyYAML parses unquoted 12:50 as base-60 integer (790).
    This detects integer values in *_time or 'time' fields and converts back to HH:MM.
    """
    if not TIME_FIELD_PATTERN.match(field_name):
        return value
    if not isinstance(value, int):
        return value
    if value < 0:
        return value
    hours = value // 60
    minutes = value % 60
    if hours > 23:
        return value
    return f"{hours:02d}:{minutes:02d}"


def fix_time_fields(data):
    """Apply sexagesimal fix to all time-like fields in a frontmatter dict."""
    fixed = {}
    for key, value in data.items():
        if isinstance(value, dict):
            fixed[key] = fix_time_fields(value)
        elif isinstance(value, list):
            fixed[key] = value
        else:
            fixed[key] = fix_sexagesimal_time(key, value)
    return fixed


def extract_frontmatter(content):
    """Extract YAML frontmatter between --- delimiters. Returns (metadata, body)."""
    if not content.startswith('---'):
        return {}, content
    parts = content.split('---', 2)
    if len(parts) < 3:
        return {}, content
    yaml_text = parts[1]
    body = parts[2] if len(parts) > 2 else ''
    metadata = load_yaml(yaml_text)
    metadata = fix_time_fields(metadata)
    return metadata, body


def should_exclude_file(filepath, metadata, include_docs=False):
    """Determine if a file should be excluded from extraction.

    Excludes Class/ definitions, templates, dashboards, engine source files.
    Override with include_docs=True.
    """
    if include_docs:
        return False
    if PATTERN_DIR_EXCLUDE.search(filepath):
        return True
    if PATTERN_FILE_EXCLUDE.search(filepath):
        return True
    tags = metadata.get('tags', [])
    if not isinstance(tags, list):
        tags = [tags] if tags else []
    for tag in tags:
        tag_str = str(tag).lower()
        if 'template' in tag_str or 'dashboard' in tag_str:
            return True
    if metadata.get('fileClass') and '/Class/' in filepath:
        return True
    return False


def file_has_tag(metadata, tag):
    """Check if a file's frontmatter contains the given tag."""
    tags = metadata.get('tags', [])
    if not isinstance(tags, list):
        tags = [tags] if tags else []
    tag_variants = set()
    clean_tag = tag.lstrip('#')
    tag_variants.add(clean_tag)
    tag_variants.add('#' + clean_tag)
    for t in tags:
        t_str = str(t).lstrip('#')
        if t_str == clean_tag or str(t) == '#' + clean_tag:
            return True
    type_field = metadata.get('type', '')
    if isinstance(type_field, list):
        for tf in type_field:
            if str(tf).lstrip('#') == clean_tag:
                return True
    elif str(type_field).lstrip('#') == clean_tag:
        return True
    return False


def discover_tracker_dirs(vault_root):
    """Dynamically discover directories containing tracker files.

    Scans for markdown files that have type/ tags in frontmatter,
    returns the set of directories that contain them.
    """
    tracker_dirs = set()
    for dirpath, dirnames, filenames in os.walk(vault_root):
        dirnames[:] = [d for d in dirnames if d not in ('.git', '.obsidian', 'node_modules')]
        for filename in filenames:
            if not filename.endswith('.md'):
                continue
            filepath = os.path.join(dirpath, filename)
            try:
                with open(filepath, 'r', encoding='utf-8') as f:
                    content = f.read(4096)
            except (IOError, UnicodeDecodeError):
                continue
            if not content.startswith('---'):
                continue
            parts = content.split('---', 2)
            if len(parts) < 3:
                continue
            metadata = load_yaml(parts[1])
            tags = metadata.get('tags', [])
            if not isinstance(tags, list):
                tags = [tags] if tags else []
            has_tracker_tag = any(
                str(t).lstrip('#').startswith('type/') for t in tags
            )
            if has_tracker_tag:
                rel_dir = os.path.relpath(dirpath, vault_root)
                tracker_dirs.add(rel_dir)
    return tracker_dirs


def extract_date(metadata, filename):
    """Extract a date from metadata fields or filename. Returns ISO date string or None."""
    for field in ('date', 'created', 'entry_date'):
        value = metadata.get(field)
        if value:
            date_str = str(value)[:10]
            try:
                datetime.strptime(date_str, '%Y-%m-%d')
                return date_str
            except ValueError:
                pass
    date_match = re.search(r'(\d{4}-\d{2}-\d{2})', filename)
    if date_match:
        return date_match.group(1)
    return None


def filter_by_date(entries, last_days=None, last_entries=None):
    """Filter entries by relative time flags."""
    if last_days is not None:
        cutoff = datetime.now() - timedelta(days=last_days)
        cutoff_str = cutoff.strftime('%Y-%m-%d')
        entries = [e for e in entries if e.get('date') and e['date'] >= cutoff_str]
    if last_entries is not None:
        entries.sort(key=lambda e: e.get('date', ''), reverse=True)
        entries = entries[:last_entries]
    return entries


def scan_tag(vault_root, tag, include_docs=False, search_dirs=None):
    """Scan the vault for files matching the given tag. Returns list of entry dicts."""
    entries = []
    search_paths = search_dirs if search_dirs else [vault_root]
    seen_files = set()

    for search_path in search_paths:
        if not os.path.isdir(search_path):
            continue
        for dirpath, dirnames, filenames in os.walk(search_path):
            dirnames[:] = [
                d for d in dirnames
                if d not in ('.git', '.obsidian', 'node_modules')
            ]
            for filename in filenames:
                if not filename.endswith('.md'):
                    continue
                filepath = os.path.join(dirpath, filename)
                if filepath in seen_files:
                    continue

                try:
                    with open(filepath, 'r', encoding='utf-8') as f:
                        content = f.read()
                except (IOError, UnicodeDecodeError):
                    continue

                metadata, body = extract_frontmatter(content)
                if not metadata:
                    continue

                rel_path = os.path.relpath(filepath, vault_root)
                if should_exclude_file(rel_path, metadata, include_docs):
                    continue

                if not file_has_tag(metadata, tag):
                    continue

                seen_files.add(filepath)
                entry = build_entry(metadata, rel_path, filename, body)
                entries.append(entry)

    return entries


def build_entry(metadata, rel_path, filename, body):
    """Build a normalised entry dict from frontmatter metadata."""
    entry = {}
    skip_keys = {'tags', 'type', 'fileClass', 'file'}
    for key, value in metadata.items():
        if key.lower() in skip_keys:
            continue
        if key.startswith('file'):
            continue
        entry[key] = value
    entry['date'] = extract_date(metadata, filename)
    entry['_source_file'] = rel_path
    return entry


def flatten_for_csv(data, prefix=''):
    """Flatten nested dict/list structures for CSV/TSV output."""
    items = {}
    for key, value in data.items():
        csv_key = f"{prefix}{key}" if prefix else key
        if isinstance(value, dict):
            items.update(flatten_for_csv(value, f"{csv_key}."))
        elif isinstance(value, list):
            items[csv_key] = '; '.join(str(v) for v in value)
        elif value is None:
            items[csv_key] = ''
        else:
            items[csv_key] = str(value)
    return items


def output_json(entries, multi_tag=False):
    """Format entries as JSON."""
    if multi_tag:
        return json.dumps(entries, indent=2, default=str, ensure_ascii=False)
    return json.dumps(entries, indent=2, default=str, ensure_ascii=False)


def output_delimited(entries, delimiter=','):
    """Format entries as CSV or TSV."""
    if not entries:
        return ''
    flat_entries = [flatten_for_csv(e) for e in entries]
    all_fields = set()
    for entry in flat_entries:
        all_fields.update(entry.keys())
    fieldnames = sorted(all_fields, key=lambda f: (f != 'date', f.startswith('_'), f))
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=fieldnames, delimiter=delimiter,
                            extrasaction='ignore')
    writer.writeheader()
    for entry in flat_entries:
        writer.writerow(entry)
    return output.getvalue()


def compute_completeness(entries, tag=None):
    """Compute schema completeness report for entries.

    Reports per-field coverage, always-empty fields, date range, and total count.
    """
    if not entries:
        report = {
            'total_entries': 0,
            'date_range': None,
            'field_coverage': {},
            'always_empty': [],
        }
        if tag:
            report['tracker_type'] = tag
        return report

    all_fields = set()
    populated_count = {}
    dates = []

    for entry in entries:
        entry_date = entry.get('date')
        if entry_date:
            dates.append(entry_date)
        for key, value in entry.items():
            if key.startswith('_'):
                continue
            all_fields.add(key)
            is_populated = value is not None and value != ''
            if is_populated:
                populated_count[key] = populated_count.get(key, 0) + 1

    total = len(entries)
    coverage = {}
    always_empty = []

    for field in sorted(all_fields):
        count = populated_count.get(field, 0)
        pct = round((count / total) * 100, 1) if total > 0 else 0
        coverage[field] = {
            'populated': count,
            'coverage_pct': pct,
        }
        if count == 0:
            always_empty.append(field)

    dates.sort()
    report = {
        'total_entries': total,
        'date_range': {'earliest': dates[0] if dates else None,
                       'latest': dates[-1] if dates else None},
        'field_coverage': coverage,
        'always_empty': always_empty,
    }
    if tag:
        report['tracker_type'] = tag
    return report


def main():
    parser = argparse.ArgumentParser(
        description='Extract personal tracker entries as JSON/CSV/TSV'
    )
    parser.add_argument('tag', nargs='?', default=None,
                        help='Tracker tag to extract (e.g. type/nicotine-log)')
    parser.add_argument('--tags', dest='tags_csv', default=None,
                        help='Comma-separated tags for batch extraction')
    parser.add_argument('--format', dest='output_format', choices=['json', 'csv', 'tsv'],
                        default='json', help='Output format (default: json)')
    parser.add_argument('--fields', dest='fields_csv', default=None,
                        help='Comma-separated field names to include')
    parser.add_argument('--summary', action='store_true',
                        help='Output summary statistics instead of raw entries')
    parser.add_argument('--last-days', dest='last_days', type=int, default=None,
                        help='Only extract entries from the last N days')
    parser.add_argument('--last-entries', dest='last_entries', type=int, default=None,
                        help='Only extract the last N entries by date')
    parser.add_argument('--include-docs', dest='include_docs', action='store_true',
                        help='Include documentation/template/dashboard files (default: entries only)')
    parser.add_argument('--check-completeness', dest='check_completeness', action='store_true',
                        help='Report per-field coverage and schema completeness')
    parser.add_argument('--vault-root', dest='vault_root', default=VAULT_ROOT,
                        help='Vault root directory (default: ~/vaults/baphled)')
    args = parser.parse_args()

    if not args.tag and not args.tags_csv:
        parser.print_help()
        sys.exit(1)

    if args.tags_csv:
        tags = [t.strip() for t in args.tags_csv.split(',') if t.strip()]
    elif args.tag:
        tags = [args.tag.strip()]
    else:
        parser.print_help()
        sys.exit(1)

    vault_root = os.path.expanduser(args.vault_root)
    if not os.path.isdir(vault_root):
        print(json.dumps({'error': f'Vault root not found: {vault_root}'}))
        sys.exit(1)

    tracker_dirs = discover_tracker_dirs(vault_root)
    search_dirs = [os.path.join(vault_root, d) for d in tracker_dirs]
    if not search_dirs:
        search_dirs = [vault_root]

    if args.check_completeness:
        all_reports = {}
        for tag in tags:
            entries = scan_tag(vault_root, tag, args.include_docs, search_dirs)
            entries = filter_by_date(entries, args.last_days, args.last_entries)
            all_reports[tag] = compute_completeness(entries, tag)
        print(json.dumps(all_reports, indent=2, default=str, ensure_ascii=False))
        return

    if len(tags) > 1:
        combined = []
        for tag in tags:
            entries = scan_tag(vault_root, tag, args.include_docs, search_dirs)
            entries = filter_by_date(entries, args.last_days, args.last_entries)
            for entry in entries:
                entry['tracker_type'] = tag
            combined.extend(entries)

        if args.fields_csv:
            allowed = set(f.strip() for f in args.fields_csv.split(','))
            allowed.update({'date', 'tracker_type', '_source_file'})
            combined = [
                {k: v for k, v in e.items() if k in allowed}
                for e in combined
            ]

        if args.output_format == 'csv':
            print(output_delimited(combined, ','))
        elif args.output_format == 'tsv':
            print(output_delimited(combined, '\t'))
        else:
            print(output_json(combined, multi_tag=True))
        return

    tag = tags[0]
    entries = scan_tag(vault_root, tag, args.include_docs, search_dirs)
    entries = filter_by_date(entries, args.last_days, args.last_entries)

    if args.fields_csv:
        allowed = set(f.strip() for f in args.fields_csv.split(','))
        allowed.update({'date', '_source_file'})
        entries = [
            {k: v for k, v in e.items() if k in allowed}
            for e in entries
        ]

    if args.summary:
        print(compute_summary(entries))
        return

    if args.output_format == 'csv':
        print(output_delimited(entries, ','))
    elif args.output_format == 'tsv':
        print(output_delimited(entries, '\t'))
    else:
        print(output_json(entries))


def compute_summary(entries):
    """Compute summary statistics for numeric fields."""
    if not entries:
        return json.dumps({'total': 0, 'message': 'No entries found'})

    numeric_fields = set()
    all_values = {}
    dates = []

    for entry in entries:
        if entry.get('date'):
            dates.append(entry['date'])
        for key, value in entry.items():
            if key.startswith('_') or key == 'date':
                continue
            if isinstance(value, (int, float)):
                numeric_fields.add(key)
                all_values.setdefault(key, []).append(value)

    summary = {
        'total_entries': len(entries),
        'date_range': {
            'earliest': min(dates) if dates else None,
            'latest': max(dates) if dates else None,
        },
        'numeric_stats': {},
    }

    for field in sorted(numeric_fields):
        values = all_values[field]
        if not values:
            continue
        sorted_vals = sorted(values)
        count = len(sorted_vals)
        mid = count // 2
        if count % 2 == 0:
            median = (sorted_vals[mid - 1] + sorted_vals[mid]) / 2
        else:
            median = sorted_vals[mid]
        summary['numeric_stats'][field] = {
            'count': count,
            'min': sorted_vals[0],
            'max': sorted_vals[-1],
            'mean': round(sum(sorted_vals) / count, 2),
            'median': median,
        }

    return json.dumps(summary, indent=2, default=str)


if __name__ == '__main__':
    main()
