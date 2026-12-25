#!/usr/bin/env bash
set -euo pipefail

# 定位仓库根目录
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

DEPLOY_HOST="${DEPLOY_HOST:-106.54.36.167}"
DEPLOY_USER="${DEPLOY_USER:-root}"
DEPLOY_PORT="${DEPLOY_PORT:-22}"
DEPLOY_BRANCH="${DEPLOY_BRANCH:-main}"
REMOTE_WEB_ROOT="${REMOTE_WEB_ROOT:-/data/nginx/www/blogs}"
REMOTE_SERVER_DIR="${REMOTE_SERVER_DIR:-/data/app/blogs/blogs}"
SKIP_BUILD="${SKIP_BUILD:-0}"
DEPLOY_SERVER_SYNC="${DEPLOY_SERVER_SYNC:-0}"
DRY_RUN="${DRY_RUN:-0}"

REMOTE="${DEPLOY_USER}@${DEPLOY_HOST}"
SSH_CMD=(ssh -p "$DEPLOY_PORT" "$REMOTE")
RSYNC_SSH="ssh -p ${DEPLOY_PORT}"

# 打印并执行命令（DRY_RUN=1 时仅打印不执行）
run_cmd() {
  printf '[deploy]'
  for arg in "$@"; do
    printf ' %q' "$arg"
  done
  printf '\n'
  if [[ "$DRY_RUN" != "1" ]]; then
    "$@"
  fi
}

# 部署前端静态站点（client 或 admin）
deploy_static() {
  local target="$1"
  local build_script="$2"
  local local_dist="${ROOT_DIR}/projects/${target}/dist"
  local remote_dist="${REMOTE_WEB_ROOT}/${target}/dist"

  echo "=== 开始部署 ${target} -> ${REMOTE}:${remote_dist} ==="

  if [[ "$SKIP_BUILD" != "1" ]]; then
    run_cmd pnpm run "$build_script"
  else
    echo "[deploy] 已跳过本地构建（SKIP_BUILD=1）"
  fi

  if [[ "$DRY_RUN" != "1" && ! -d "$local_dist" ]]; then
    echo "[deploy] 错误：构建产物目录不存在：${local_dist}" >&2
    exit 1
  fi

  run_cmd "${SSH_CMD[@]}" "mkdir -p '${remote_dist}'"
  run_cmd rsync -avz --delete -e "$RSYNC_SSH" "${local_dist}/" "${REMOTE}:${remote_dist}/"

  echo "=== ${target} 部署完成 ==="
}

# 部署服务端（Docker Compose）
deploy_server() {
  echo "=== 开始部署 server -> ${REMOTE}:${REMOTE_SERVER_DIR} ==="

  if [[ "$DEPLOY_SERVER_SYNC" == "1" ]]; then
    echo "[deploy] 使用本地源码 rsync 同步模式（已排除 .env*、node_modules、dist、.git）"
    run_cmd "${SSH_CMD[@]}" "mkdir -p '${REMOTE_SERVER_DIR}'"
    run_cmd rsync -avz \
      --exclude='.git' \
      --exclude='node_modules' \
      --exclude='dist' \
      --exclude='.env*' \
      --exclude='projects/server/.enz~' \
      --exclude='.DS_Store' \
      -e "$RSYNC_SSH" \
      "${ROOT_DIR}/" "${REMOTE}:${REMOTE_SERVER_DIR}/"

    run_cmd "${SSH_CMD[@]}" \
      "cd '${REMOTE_SERVER_DIR}' && docker compose up -d --build blogs_node && docker image prune -f && docker compose ps blogs_node"
  else
    echo "[deploy] 使用服务器 git pull（分支：${DEPLOY_BRANCH}）构建模式"
    run_cmd "${SSH_CMD[@]}" \
      "cd '${REMOTE_SERVER_DIR}' && git pull --ff-only origin '${DEPLOY_BRANCH}' && docker compose up -d --build blogs_node && docker image prune -f && docker compose ps blogs_node"
  fi

  echo "=== server 部署完成 ==="
}

usage() {
  cat <<'EOF'
用法:
  bash scripts/deploy.sh <client|admin|server>

环境变量（均为可选）:
  DEPLOY_HOST         服务器地址（默认: 106.54.36.167）
  DEPLOY_USER         SSH 用户（默认: root）
  DEPLOY_PORT         SSH 端口（默认: 22）
  DEPLOY_BRANCH       server 拉取分支（默认: main）
  REMOTE_WEB_ROOT     Nginx 静态目录根路径（默认: /data/nginx/www/blogs）
  REMOTE_SERVER_DIR   服务端部署目录（默认: /data/app/blogs/blogs）
  SKIP_BUILD=1        跳过 client/admin 本地打包，直接上传现有 dist
  DEPLOY_SERVER_SYNC=1  server 改用本地 rsync 同步源码（排除 .env*）后构建
  DRY_RUN=1           演练模式，仅打印将执行的命令
EOF
}

TARGET="${1:-}"
case "$TARGET" in
  client)
    deploy_static "client" "build:client"
    ;;
  admin)
    deploy_static "admin" "build:admin"
    ;;
  server)
    deploy_server
    ;;
  *)
    usage
    exit 1
    ;;
esac
