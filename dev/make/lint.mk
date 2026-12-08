# dev/make/lint.mk — the static checks of the engine's JavaScript, inside the
# build image. biome.json and tsconfig.json, in dev/, say what they cover: the
# engine, the reader and the tests.
#
#   make lint     Biome (rules and formatting, only checked), then the type check
#   make format   apply Biome's fixes and formatting

.PHONY: lint format

lint: $(IMAGE_STAMP)
	$(DOCKER_RUN) -w /app/dev $(BUILD_IMAGE) biome ci ../engine ../reader .
	$(DOCKER_RUN) $(BUILD_IMAGE) tsc -p dev

format: $(IMAGE_STAMP)
	$(DOCKER_RUN) -w /app/dev $(BUILD_IMAGE) biome check --write ../engine ../reader .
