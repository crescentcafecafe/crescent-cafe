#!/usr/bin/env bash
# Compiles the pure-Kotlin core (no Android needed) and runs 54 behaviour checks. Needs kotlinc on PATH.
set -e; cd "$(dirname "$0")/.."
kotlinc app/src/main/java/com/crescentcafe/app/core/*.kt tools/core-checks/CoreChecks.kt -include-runtime -d /tmp/corechecks.jar
java -jar /tmp/corechecks.jar
