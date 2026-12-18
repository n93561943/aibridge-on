# 온라인 저지 채점 워커 이미지. 빌드 컨텍스트는 저장소 루트다(lib/judge의 판정 모듈을 함께 쓴다).
#   docker compose -f worker/docker-compose.yml build worker
# 컨텍스트에 들어가는 파일은 worker/Dockerfile.dockerignore로 최소한만 허용한다(.env 등 제외).
FROM node:22-slim

WORKDIR /app

COPY worker/package.json worker/package-lock.json worker/
RUN cd worker && npm ci --omit=dev && npm cache clean --force

COPY lib/judge/language.ts lib/judge/piston.ts lib/judge/verdict.ts lib/judge/
COPY worker/src worker/src
# 배포 후 확인용 스모크 테스트(Piston만 쓰고 DB는 안 씀)
COPY worker/scripts worker/scripts

ENV NODE_ENV=production
USER node
CMD ["worker/node_modules/.bin/tsx", "worker/src/index.ts"]
