#!/bin/sh
set -eu
: "${SONAR_ORGANIZATION:?Set SONAR_ORGANIZATION to your Cloud organization key}"
: "${SONAR_PROJECT_KEY:?Set SONAR_PROJECT_KEY to your Cloud project key}"
: "${SONAR_TOKEN:?Set SONAR_TOKEN to your analysis token}"
exec sonar-scanner-npm "-Dsonar.organization=$SONAR_ORGANIZATION" "-Dsonar.projectKey=$SONAR_PROJECT_KEY" -Dsonar.qualitygate.wait=true
