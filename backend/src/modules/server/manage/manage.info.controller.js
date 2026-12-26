const infoService = require('./manage.info.service');
const { renameServerSchema, dockerImageSchema, activityQuerySchema } = require('./manage.schemas');
const { parseOrThrow, makeAction, auditServerAction, sendNoCache } = require('./manage.http');

function createInfoHandlers(isAdmin) {
  return {
    getDetails: makeAction(isAdmin, async (_req, res, ctx) => {
      const { details } = await infoService.getDetails(ctx);
      return sendNoCache(res, details);
    }),
    rename: makeAction(isAdmin, async (req, res, ctx) => {
      const payload = parseOrThrow(renameServerSchema, req.body);
      const { server, result } = await infoService.rename(ctx, payload);
      await auditServerAction(req, isAdmin, 'rename', server, {
        changes: { name: { old: server.name, new: payload.name } },
        ...(payload.description !== undefined ? { description: payload.description } : {}),
      });
      return sendNoCache(res, result);
    }, 'settings.rename'),
    reinstall: makeAction(isAdmin, async (req, res, ctx) => {
      const { server, result } = await infoService.reinstall(ctx);
      await auditServerAction(req, isAdmin, 'reinstall', server);
      return sendNoCache(res, result);
    }, 'settings.reinstall'),
    updateDockerImage: makeAction(isAdmin, async (req, res, ctx) => {
      const payload = parseOrThrow(dockerImageSchema, req.body);
      const { server, result } = await infoService.updateDockerImage(ctx, payload.dockerImage);
      await auditServerAction(req, isAdmin, 'docker_image', server, { dockerImage: payload.dockerImage });
      return sendNoCache(res, result);
    }, 'startup.docker-image'),
    getActivity: makeAction(isAdmin, async (req, res, ctx) => {
      const query = parseOrThrow(activityQuerySchema, req.query, 'ERR_INVALID_QUERY_PARAMS');
      const result = await infoService.getActivity(ctx, query);
      return sendNoCache(res, result);
    }, 'activity.read'),
  };
}

module.exports = { createInfoHandlers };
