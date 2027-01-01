#!/usr/bin/env python3
"""Check Git object changes for a content-only publishing candidate."""

import argparse
import re
import subprocess
import sys


JSON_PATHS = {b"data/site.json", b"data/products.json", b"data/categories.json"}
MEDIA_PATH = re.compile(
    rb"(?:assets/(?:products|company)|data/assets/company)/"
    rb"(?:[A-Za-z0-9_-]+/)*[A-Za-z0-9_-]+\.(?:avif|gif|jpe?g|png|webp)"
)
OID = re.compile(r"[0-9a-f]{40}")


def git(*args):
    return subprocess.check_output(["git", *args])


def check(base, candidate):
    if not OID.fullmatch(base) or not OID.fullmatch(candidate):
        raise ValueError("Cần hai SHA commit đầy đủ.")
    for revision in (base, candidate):
        if git("cat-file", "-t", revision).strip() != b"commit":
            raise ValueError("Đầu vào phải là commit.")
    parents = git("rev-list", "--parents", "-n", "1", candidate).split()
    if parents != [candidate.encode(), base.encode()]:
        raise ValueError("Ứng viên phải có đúng một commit cha, trùng phiên bản cơ sở.")
    diff = git("diff-tree", "--no-commit-id", "-r", "--raw", "-z",
               "--no-renames", base, candidate).split(b"\0")
    failures = []
    if diff == [b""]:
        return ["Không có thay đổi để xuất bản."]
    for header, path in zip(diff[0:-1:2], diff[1:-1:2]):
        old_mode, new_mode, _, _, status = header[1:].split()
        expected = {b"000000", b"100644"}
        permitted = path in JSON_PATHS or MEDIA_PATH.fullmatch(path)
        if not permitted or old_mode not in expected or new_mode not in expected:
            failures.append(f"Tệp hoặc kiểu tệp ngoài phạm vi: {path!r}")
        elif status not in {b"A", b"M", b"D"} or path in JSON_PATHS and status == b"D":
            failures.append(f"Thao tác trên tệp không được phép: {path!r}")
    return failures


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("base", help="SHA cơ sở lấy từ nhánh tin cậy")
    parser.add_argument("candidate", help="SHA ứng viên do hệ thống tạo")
    args = parser.parse_args()
    try:
        failures = check(args.base, args.candidate)
    except (ValueError, subprocess.CalledProcessError) as error:
        failures = [str(error)]
    if failures:
        for failure in failures:
            print(failure, file=sys.stderr)
        return 1
    print("Đạt kiểm tra phạm vi tệp. Cần tiếp tục kiểm tra nội dung và bản dựng.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
