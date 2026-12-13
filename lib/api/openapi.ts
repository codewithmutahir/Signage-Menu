// OpenAPI 3.0 description of the public API. Served at /api/v1/openapi.json and rendered at /api-docs.
// Keep it in step with app/api/**: tests/unit/openapi.test.ts fails when a route is missing here.

type Schema = Record<string, unknown>;

const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });

const dataEnvelope = (schema: Schema): Schema => ({
  type: "object",
  required: ["data"],
  properties: { data: schema },
});

const ok = (description: string, schema: Schema) => ({
  description,
  content: { "application/json": { schema: dataEnvelope(schema) } },
});

const jsonBody = (schema: Schema) => ({
  required: true,
  content: { "application/json": { schema } },
});

const fileBody = (description: string) => ({
  required: true,
  content: {
    "multipart/form-data": {
      schema: {
        type: "object",
        required: ["file"],
        properties: { file: { type: "string", format: "binary", description } },
      },
    },
  },
});

const uuidPath = (name: string, description: string) => ({
  name,
  in: "path",
  required: true,
  description,
  schema: { type: "string", format: "uuid" },
});

const queryParam = (name: string, description: string, schema: Schema = { type: "string" }) => ({
  name,
  in: "query",
  required: false,
  description,
  schema,
});

const pageParams = [
  queryParam("limit", "Rows per page. Max 100.", { type: "integer", minimum: 1, maximum: 100 }),
  queryParam("cursor", "Cursor from the previous page's nextCursor."),
  queryParam("q", "Search text. Trimmed by the server."),
];

const errorResponses = {
  400: { $ref: "#/components/responses/BadRequest" },
  401: { $ref: "#/components/responses/Unauthorized" },
  403: { $ref: "#/components/responses/Forbidden" },
  404: { $ref: "#/components/responses/NotFound" },
  429: { $ref: "#/components/responses/TooManyRequests" },
  500: { $ref: "#/components/responses/ServerError" },
};

const member = [{ cookieAuth: [] }];

const pageOf = (items: Schema): Schema => ({
  type: "object",
  required: ["items", "page"],
  properties: {
    items: { type: "array", items },
    page: {
      type: "object",
      required: ["limit", "offset", "total"],
      properties: { limit: { type: "integer" }, offset: { type: "integer" }, total: { type: "integer" } },
    },
  },
});

const Zone = {
  type: "object",
  description: "A screen layout zone. `t` says which kind: menu, promo, clock, or slides.",
  required: ["id", "t", "r"],
  properties: {
    id: { type: "string" },
    t: { type: "string", enum: ["menu", "promo", "clock", "slides"] },
    r: {
      type: "array",
      minItems: 4,
      maxItems: 4,
      items: { type: "number" },
      description: "[x, y, width, height] as percentages of the screen.",
    },
  },
  additionalProperties: true,
};

const schemas = {
  Error: {
    type: "object",
    required: ["error"],
    properties: {
      error: {
        type: "object",
        required: ["message"],
        properties: { message: { type: "string", description: "Short text that is safe to show to staff." } },
      },
    },
  },
  Zone,
  MenuItem: {
    type: "object",
    required: ["id", "name", "price", "category", "available"],
    properties: {
      id: { type: "string", format: "uuid" },
      name: { type: "string" },
      price: { type: "number" },
      category: { type: "string" },
      available: { type: "boolean" },
      image: {
        type: "object",
        nullable: true,
        properties: {
          src: { type: "string", format: "uri" },
          updatedAt: { type: "integer" },
          radius: { type: "number" },
          fit: { type: "string", enum: ["cover", "contain"] },
          borderWidth: { type: "number" },
          borderColor: { type: "string" },
        },
      },
    },
  },
  ItemPage: {
    type: "object",
    required: ["items", "nextCursor", "total"],
    properties: {
      items: { type: "array", items: ref("MenuItem") },
      nextCursor: { type: "string", nullable: true },
      total: { type: "integer", description: "Count for the current search." },
    },
  },
  Screen: {
    type: "object",
    required: ["id", "name", "orientation", "place", "defaultPlaylistId", "zones"],
    properties: {
      id: { type: "string", format: "uuid" },
      name: { type: "string" },
      orientation: { type: "string", enum: ["landscape", "portrait"] },
      lastSeen: { type: "string", format: "date-time", nullable: true },
      place: { type: "string", description: "Location name, or empty." },
      defaultPlaylistId: { type: "string", format: "uuid", nullable: true },
      zones: { type: "array", items: ref("Zone") },
    },
  },
  PlaylistItem: {
    type: "object",
    required: ["id", "screenId", "durationSec", "transition"],
    properties: {
      id: { type: "string", format: "uuid" },
      screenId: { type: "string", format: "uuid" },
      durationSec: { type: "integer", minimum: 1 },
      transition: { type: "string", enum: ["fade", "slide", "none"] },
    },
  },
  Playlist: {
    type: "object",
    required: ["id", "name", "items"],
    properties: {
      id: { type: "string", format: "uuid" },
      name: { type: "string" },
      items: { type: "array", items: ref("PlaylistItem") },
    },
  },
  PlaylistSummary: {
    type: "object",
    required: ["id", "name", "itemCount"],
    properties: {
      id: { type: "string", format: "uuid" },
      name: { type: "string" },
      itemCount: { type: "integer" },
    },
  },
  PlaylistPage: {
    type: "object",
    required: ["playlists", "nextCursor"],
    properties: {
      playlists: { type: "array", items: ref("PlaylistSummary") },
      nextCursor: { type: "string", nullable: true },
    },
  },
  ScheduleRule: {
    type: "object",
    required: ["id", "days", "from", "to", "playlistId"],
    properties: {
      id: { type: "string", format: "uuid" },
      days: { type: "array", items: { type: "integer", minimum: 0, maximum: 6 }, description: "0 = Sunday." },
      from: { type: "string", example: "09:00" },
      to: { type: "string", example: "17:30" },
      playlistId: { type: "string", format: "uuid" },
    },
  },
  Location: {
    type: "object",
    required: ["id", "name"],
    properties: {
      id: { type: "string", format: "uuid" },
      name: { type: "string" },
    },
  },
  Template: {
    type: "object",
    required: ["id", "name", "zones"],
    properties: {
      id: { type: "string", format: "uuid" },
      name: { type: "string" },
      zones: { type: "array", items: ref("Zone") },
    },
  },
  MediaAsset: {
    type: "object",
    required: ["id", "name", "src", "byteSize", "createdAt"],
    properties: {
      id: { type: "string", format: "uuid" },
      name: { type: "string" },
      src: { type: "string", format: "uri" },
      byteSize: { type: "integer" },
      createdAt: { type: "string", format: "date-time" },
    },
  },
  MediaStorage: {
    type: "object",
    required: ["usedBytes", "limitBytes", "remainingBytes"],
    properties: {
      usedBytes: { type: "integer" },
      limitBytes: { type: "integer", description: "Per-organization limit (100 MB)." },
      remainingBytes: { type: "integer" },
    },
  },
  MediaPage: {
    type: "object",
    required: ["items", "nextCursor", "total", "storage"],
    properties: {
      items: { type: "array", items: ref("MediaAsset") },
      nextCursor: { type: "string", nullable: true },
      total: { type: "integer" },
      storage: ref("MediaStorage"),
    },
  },
  MediaUpload: {
    type: "object",
    required: ["assets", "storage"],
    properties: {
      assets: { type: "array", items: ref("MediaAsset") },
      storage: ref("MediaStorage"),
    },
  },
  MediaDelete: {
    type: "object",
    required: ["ids", "storage"],
    properties: {
      ids: { type: "array", items: { type: "string", format: "uuid" }, description: "Ids that were actually removed." },
      storage: ref("MediaStorage"),
    },
  },
  TeamMember: {
    type: "object",
    required: ["userId", "email", "name", "role", "locationScope"],
    properties: {
      userId: { type: "string", format: "uuid" },
      email: { type: "string", format: "email" },
      name: { type: "string" },
      role: { type: "string", enum: ["owner", "admin", "editor", "viewer"] },
      locationScope: { type: "string", description: "'all' or one location name." },
    },
  },
  TeamInvite: {
    type: "object",
    required: ["id", "email", "role", "locationScope", "expiresAt"],
    properties: {
      id: { type: "string", format: "uuid" },
      email: { type: "string", format: "email" },
      role: { type: "string" },
      locationScope: { type: "string" },
      expiresAt: { type: "string", format: "date-time" },
    },
  },
  Session: {
    type: "object",
    required: ["status"],
    properties: {
      status: { type: "string", enum: ["signed-out", "confirm-email", "needs-organization", "ready"] },
      email: { type: "string" },
      organizationName: { type: "string" },
      canEdit: { type: "boolean" },
      canManageTeam: { type: "boolean" },
      role: { type: "string" },
      locationScope: { type: "string" },
    },
  },
  AlertSettings: {
    type: "object",
    required: ["offline", "empty", "sold"],
    properties: {
      offline: { type: "boolean", description: "Alert when a screen goes offline." },
      empty: { type: "boolean", description: "Alert when a screen has nothing to play." },
      sold: { type: "boolean", description: "Alert when an item is sold out." },
    },
  },
  Activity: {
    type: "object",
    required: ["stats", "alerts", "screens", "recent", "settings"],
    properties: {
      stats: {
        type: "object",
        properties: {
          screens: { type: "integer" },
          online: { type: "integer" },
          offline: { type: "integer" },
          notPaired: { type: "integer" },
        },
      },
      alerts: {
        type: "array",
        items: {
          type: "object",
          properties: {
            kind: { type: "string", enum: ["bad", "warn", "info"] },
            message: { type: "string" },
          },
        },
      },
      screens: {
        type: "array",
        items: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            name: { type: "string" },
            place: { type: "string" },
            status: { type: "string", enum: ["on", "off", "np"] },
            label: { type: "string" },
            detail: { type: "string" },
            playing: { type: "string" },
          },
        },
      },
      recent: {
        type: "array",
        items: {
          type: "object",
          properties: {
            id: { type: "string" },
            what: { type: "string" },
            who: { type: "string" },
            at: { type: "string", format: "date-time" },
          },
        },
      },
      settings: ref("AlertSettings"),
    },
  },
  PlayerContent: {
    type: "object",
    required: ["version", "mode", "screen", "items"],
    properties: {
      version: { type: "string", nullable: true },
      mode: { type: "string", enum: ["design", "playlist"] },
      screen: {
        type: "object",
        required: ["name", "orientation", "zones"],
        properties: {
          id: { type: "string", format: "uuid" },
          name: { type: "string" },
          orientation: { type: "string", enum: ["landscape", "portrait"] },
          zones: { type: "array", items: ref("Zone") },
        },
      },
      items: { type: "array", items: ref("MenuItem") },
      playlist: {
        type: "object",
        properties: {
          id: { type: "string", format: "uuid" },
          frames: {
            type: "array",
            items: {
              type: "object",
              properties: {
                screenId: { type: "string", format: "uuid" },
                name: { type: "string" },
                orientation: { type: "string", enum: ["landscape", "portrait"] },
                zones: { type: "array", items: ref("Zone") },
                durationSec: { type: "integer" },
                transition: { type: "string", enum: ["fade", "slide", "none"] },
              },
            },
          },
        },
      },
    },
  },
  PairingPoll: {
    type: "object",
    required: ["status"],
    properties: {
      status: { type: "string", enum: ["pending", "expired", "paired"] },
      token: { type: "string", description: "Device token. Only present when status is paired." },
    },
  },
  Slide: {
    type: "object",
    description: "Signage slide. Shape follows SignageSlide in lib/menu/types.ts.",
    additionalProperties: true,
  },
};

const responses = {
  BadRequest: {
    description: "The request is not valid. The message says what to fix.",
    content: { "application/json": { schema: ref("Error") } },
  },
  Unauthorized: {
    description: "Sign in first.",
    content: { "application/json": { schema: ref("Error") } },
  },
  Forbidden: {
    description: "Your role or location scope does not allow this.",
    content: { "application/json": { schema: ref("Error") } },
  },
  NotFound: {
    description: "The record does not exist in your organization.",
    content: { "application/json": { schema: ref("Error") } },
  },
  Conflict: {
    description: "The change conflicts with existing data.",
    content: { "application/json": { schema: ref("Error") } },
  },
  TooManyRequests: {
    description: "Rate limit reached. Retry after the Retry-After seconds.",
    headers: { "Retry-After": { schema: { type: "integer" } } },
    content: { "application/json": { schema: ref("Error") } },
  },
  ServerError: {
    description: "Something went wrong on the server. The details are logged, not returned.",
    content: { "application/json": { schema: ref("Error") } },
  },
};

const tags = {
  Session: "Sign-in state and sign-up",
  Organization: "Business account",
  Screens: "TV screens: pairing, layout, and schedules",
  Items: "Menu items and item photos",
  Playlists: "Playlists of screens and durations",
  Schedules: "Time-based playlist rules per screen",
  Locations: "Locations a screen can belong to",
  Media: "Media library images",
  Signage: "Signage slides",
  Templates: "Saved screen layouts",
  Team: "Members and invites (owner only)",
  Activity: "Online status and alerts",
  Player: "Anonymous TV player (pairing and content)",
  Health: "Uptime check",
};

const paths = {
  "/health": {
    get: {
      tags: ["Health"],
      operationId: "getHealth",
      summary: "Database health",
      description: "Also served unversioned at /api/health so uptime monitors keep working. Returns a plain body, not the data envelope.",
      security: [],
      responses: {
        200: { description: "Database reachable.", content: { "application/json": { schema: { type: "object", properties: { ok: { type: "boolean" }, time: { type: "string", format: "date-time" } } } } } },
        503: { description: "Database unreachable.", content: { "application/json": { schema: { type: "object", properties: { ok: { type: "boolean" } } } } } },
      },
    },
  },
  "/session": {
    get: {
      tags: ["Session"],
      operationId: "getSession",
      summary: "Current sign-in state",
      description: "Works without a session too (status signed-out).",
      security: [],
      responses: { 200: ok("Session state.", ref("Session")), 500: errorResponses[500] },
    },
  },
  "/auth/sign-up": {
    post: {
      tags: ["Session"],
      operationId: "signUp",
      summary: "Create an account",
      description: "Rate limited. Input keys are checked on the server.",
      security: [],
      requestBody: jsonBody({
        type: "object",
        required: ["email", "password", "cf-turnstile-response"],
        additionalProperties: false,
        properties: {
          email: { type: "string", format: "email" },
          password: { type: "string", format: "password" },
          "cf-turnstile-response": { type: "string", description: "Turnstile token from the widget. Single use." },
        },
      }),
      responses: { 200: ok("Account state after sign-up.", ref("Session")), 400: errorResponses[400], 429: errorResponses[429], 500: errorResponses[500] },
    },
  },
  "/auth/sign-in": {
    post: {
      tags: ["Session"],
      operationId: "signIn",
      summary: "Sign in",
      description: "Rate limited. Requires a Turnstile token. Sets the session cookie.",
      security: [],
      requestBody: jsonBody({
        type: "object",
        required: ["email", "password", "cf-turnstile-response"],
        additionalProperties: false,
        properties: {
          email: { type: "string", format: "email" },
          password: { type: "string", format: "password" },
          "cf-turnstile-response": { type: "string", description: "Turnstile token from the widget. Single use." },
        },
      }),
      responses: { 200: ok("Signed in.", ref("Session")), 401: errorResponses[401], 429: errorResponses[429], 500: errorResponses[500] },
    },
  },
  "/auth/sign-out": {
    post: {
      tags: ["Session"],
      operationId: "signOut",
      summary: "Sign out",
      security: [],
      responses: { 200: ok("Signed out.", { type: "object", properties: { status: { type: "string", enum: ["signed-out"] } } }), 400: errorResponses[400], 500: errorResponses[500] },
    },
  },
  "/organization": {
    post: {
      tags: ["Organization"],
      operationId: "createOrganization",
      summary: "Create the business for a signed-in user",
      description: "Returns 409 when the user already belongs to a business.",
      security: member,
      requestBody: jsonBody({
        type: "object",
        required: ["name"],
        additionalProperties: false,
        properties: { name: { type: "string" } },
      }),
      responses: { 201: ok("Business created.", ref("Session")), 400: errorResponses[400], 401: errorResponses[401], 409: { $ref: "#/components/responses/Conflict" }, 500: errorResponses[500] },
    },
  },
  "/screens": {
    get: {
      tags: ["Screens"],
      operationId: "listScreens",
      summary: "List screens",
      security: member,
      responses: { 200: ok("Screens in the organization.", pageOf(ref("Screen"))), 401: errorResponses[401], 500: errorResponses[500] },
    },
    post: {
      tags: ["Screens"],
      operationId: "createScreen",
      summary: "Add a screen",
      description: "Editor role. Created unpaired; pair with a code from the TV.",
      security: member,
      responses: { 201: ok("Screens after create.", pageOf(ref("Screen"))), 401: errorResponses[401], 403: errorResponses[403], 500: errorResponses[500] },
    },
  },
  "/screens/{id}": {
    parameters: [uuidPath("id", "Screen id.")],
    patch: {
      tags: ["Screens"],
      operationId: "updateScreen",
      summary: "Change one screen field",
      description: "Send exactly one of: name, orientation, zones, place, defaultPlaylistId. Editor role.",
      security: member,
      requestBody: jsonBody({
        type: "object",
        minProperties: 1,
        maxProperties: 1,
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          orientation: { type: "string", enum: ["landscape", "portrait"] },
          zones: { type: "array", items: ref("Zone") },
          place: { type: "string", description: "Location name." },
          defaultPlaylistId: { type: "string", format: "uuid", nullable: true },
        },
      }),
      responses: { 200: ok("Screens after update.", pageOf(ref("Screen"))), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 500: errorResponses[500] },
    },
    delete: {
      tags: ["Screens"],
      operationId: "deleteScreen",
      summary: "Delete a screen",
      description: "Editor role. Also removes the screen's schedule and slides.",
      security: member,
      responses: { 200: ok("Screens after delete.", pageOf(ref("Screen"))), 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 500: errorResponses[500] },
    },
  },
  "/screens/{id}/pairing": {
    parameters: [uuidPath("id", "Screen id.")],
    post: {
      tags: ["Screens"],
      operationId: "pairScreen",
      summary: "Pair a screen with its code",
      description: "Editor role. The code is shown on the TV.",
      security: member,
      requestBody: jsonBody({
        type: "object",
        required: ["code"],
        additionalProperties: false,
        properties: { code: { type: "string" } },
      }),
      responses: { 200: ok("Screens after pairing.", pageOf(ref("Screen"))), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 429: errorResponses[429], 500: errorResponses[500] },
    },
    delete: {
      tags: ["Screens"],
      operationId: "unpairScreen",
      summary: "Unpair a screen",
      description: "Editor role. The TV shows a new pairing code afterwards.",
      security: member,
      responses: { 200: ok("Screens after unpair.", pageOf(ref("Screen"))), 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 500: errorResponses[500] },
    },
  },
  "/screens/{id}/schedule": {
    parameters: [uuidPath("id", "Screen id.")],
    get: {
      tags: ["Schedules"],
      operationId: "getScreenSchedule",
      summary: "Get a screen's schedule rules",
      security: member,
      responses: { 200: ok("Rules for the screen.", { type: "object", properties: { rules: { type: "array", items: ref("ScheduleRule") } } }), 401: errorResponses[401], 404: errorResponses[404], 500: errorResponses[500] },
    },
    patch: {
      tags: ["Schedules"],
      operationId: "updateScreenSchedule",
      summary: "Save default playlist and schedule rules",
      description: "Editor role. Rules are replaced as a whole.",
      security: member,
      requestBody: jsonBody({
        type: "object",
        additionalProperties: false,
        properties: {
          defaultPlaylistId: { type: "string", format: "uuid", nullable: true },
          rules: {
            type: "array",
            items: {
              type: "object",
              required: ["days", "from", "to", "playlistId"],
              properties: {
                days: { type: "array", items: { type: "integer", minimum: 0, maximum: 6 } },
                from: { type: "string", example: "09:00" },
                to: { type: "string", example: "17:30" },
                playlistId: { type: "string", format: "uuid" },
              },
            },
          },
        },
      }),
      responses: { 200: ok("Saved rules.", { type: "object", properties: { rules: { type: "array", items: ref("ScheduleRule") }, defaultPlaylistId: { type: "string", format: "uuid", nullable: true } } }), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 500: errorResponses[500] },
    },
  },
  "/screens/{id}/slides": {
    parameters: [uuidPath("id", "Screen id.")],
    post: {
      tags: ["Signage"],
      operationId: "uploadSignageSlide",
      summary: "Upload a signage slide image",
      description: "Editor role. Image is resized before upload. Max 8 MB per file; counts toward the 100 MB organization quota.",
      security: member,
      requestBody: fileBody("Image file, up to 8 MB."),
      responses: { 201: ok("The new slide.", ref("Slide")), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 429: errorResponses[429], 500: errorResponses[500] },
    },
  },
  "/screens/{id}/slides/{slideId}": {
    parameters: [uuidPath("id", "Screen id."), uuidPath("slideId", "Slide id.")],
    delete: {
      tags: ["Signage"],
      operationId: "deleteSignageSlide",
      summary: "Delete a signage slide",
      description: "Editor role. Frees the slide's storage quota.",
      security: member,
      responses: { 200: ok("Slide deleted.", { type: "object", properties: { deleted: { type: "boolean", enum: [true] } } }), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 500: errorResponses[500] },
    },
  },
  "/items": {
    get: {
      tags: ["Items"],
      operationId: "listItems",
      summary: "List menu items (paged)",
      security: member,
      parameters: pageParams,
      responses: { 200: ok("One page of items.", ref("ItemPage")), 400: errorResponses[400], 401: errorResponses[401], 500: errorResponses[500] },
    },
    post: {
      tags: ["Items"],
      operationId: "createItem",
      summary: "Add an item",
      description: "Editor role.",
      security: member,
      responses: { 201: ok("The new item.", ref("MenuItem")), 401: errorResponses[401], 403: errorResponses[403], 500: errorResponses[500] },
    },
  },
  "/items/sample": {
    post: {
      tags: ["Items"],
      operationId: "createSampleMenu",
      summary: "Add a sample menu",
      description: "Editor role. Used to fill an empty catalog.",
      security: member,
      responses: { 201: ok("Sample items.", { type: "array", items: ref("MenuItem") }), 401: errorResponses[401], 403: errorResponses[403], 500: errorResponses[500] },
    },
  },
  "/items/{id}": {
    parameters: [uuidPath("id", "Item id.")],
    patch: {
      tags: ["Items"],
      operationId: "updateItem",
      summary: "Change one item field",
      description: "Send exactly one field. Editor role.",
      security: member,
      requestBody: jsonBody({
        type: "object",
        minProperties: 1,
        maxProperties: 1,
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          price: { type: "number", minimum: 0 },
          category: { type: "string" },
          available: { type: "boolean" },
          imageStyle: {
            type: "object",
            properties: {
              radius: { type: "number" },
              fit: { type: "string", enum: ["cover", "contain"] },
              borderWidth: { type: "number" },
              borderColor: { type: "string" },
            },
          },
        },
      }),
      responses: { 200: ok("The updated item.", ref("MenuItem")), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 500: errorResponses[500] },
    },
    delete: {
      tags: ["Items"],
      operationId: "deleteItem",
      summary: "Delete an item",
      description: "Editor role. Also removes its photo.",
      security: member,
      responses: { 200: ok("Deleted item id.", { type: "object", properties: { id: { type: "string", format: "uuid" } } }), 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 500: errorResponses[500] },
    },
  },
  "/items/{id}/image": {
    parameters: [uuidPath("id", "Item id.")],
    post: {
      tags: ["Items"],
      operationId: "uploadItemImage",
      summary: "Upload an item photo",
      description: "Editor role. Max 8 MB; counts toward the organization quota.",
      security: member,
      requestBody: fileBody("Image file, up to 8 MB."),
      responses: { 200: ok("The updated item.", ref("MenuItem")), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 429: errorResponses[429], 500: errorResponses[500] },
    },
    delete: {
      tags: ["Items"],
      operationId: "deleteItemImage",
      summary: "Remove an item photo",
      description: "Editor role.",
      security: member,
      responses: { 200: ok("The updated item.", ref("MenuItem")), 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 500: errorResponses[500] },
    },
  },
  "/locations": {
    get: {
      tags: ["Locations"],
      operationId: "listLocations",
      summary: "List locations",
      security: member,
      responses: { 200: ok("Locations.", { type: "array", items: ref("Location") }), 401: errorResponses[401], 500: errorResponses[500] },
    },
    post: {
      tags: ["Locations"],
      operationId: "createLocation",
      summary: "Add a location",
      description: "Editor role.",
      security: member,
      requestBody: jsonBody({
        type: "object",
        required: ["name"],
        additionalProperties: false,
        properties: { name: { type: "string" } },
      }),
      responses: { 201: ok("Locations after create.", { type: "array", items: ref("Location") }), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 500: errorResponses[500] },
    },
  },
  "/locations/{id}": {
    parameters: [uuidPath("id", "Location id.")],
    patch: {
      tags: ["Locations"],
      operationId: "renameLocation",
      summary: "Rename a location",
      description: "Editor role.",
      security: member,
      requestBody: jsonBody({
        type: "object",
        required: ["name"],
        additionalProperties: false,
        properties: { name: { type: "string" } },
      }),
      responses: { 200: ok("Locations after rename.", { type: "array", items: ref("Location") }), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 500: errorResponses[500] },
    },
    delete: {
      tags: ["Locations"],
      operationId: "deleteLocation",
      summary: "Delete a location",
      description: "Editor role.",
      security: member,
      responses: { 200: ok("Locations after delete.", { type: "array", items: ref("Location") }), 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 500: errorResponses[500] },
    },
  },
  "/media": {
    get: {
      tags: ["Media"],
      operationId: "listMedia",
      summary: "List media library (paged)",
      security: member,
      parameters: pageParams,
      responses: { 200: ok("One page of media.", ref("MediaPage")), 400: errorResponses[400], 401: errorResponses[401], 500: errorResponses[500] },
    },
    post: {
      tags: ["Media"],
      operationId: "uploadMedia",
      summary: "Upload a media image",
      description: "Editor role. Max 8 MB per file; counts toward the 100 MB organization quota.",
      security: member,
      requestBody: fileBody("Image file, up to 8 MB."),
      responses: { 201: ok("New asset and storage usage.", ref("MediaUpload")), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 429: errorResponses[429], 500: errorResponses[500] },
    },
    delete: {
      tags: ["Media"],
      operationId: "deleteMedia",
      summary: "Delete one or many media images",
      description: "Editor role. Pass `id` for one item or `ids` (comma separated) for several.",
      security: member,
      parameters: [
        queryParam("id", "One media id.", { type: "string", format: "uuid" }),
        queryParam("ids", "Comma-separated media ids.", { type: "string" }),
      ],
      responses: { 200: ok("Removed ids and storage usage.", ref("MediaDelete")), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 500: errorResponses[500] },
    },
  },
  "/playlists": {
    get: {
      tags: ["Playlists"],
      operationId: "listPlaylistsAll",
      summary: "List all playlists (full)",
      description: "Returns every playlist with its items. Prefer /playlists/page for long lists.",
      security: member,
      responses: { 200: ok("All playlists.", { type: "array", items: ref("Playlist") }), 401: errorResponses[401], 500: errorResponses[500] },
    },
    post: {
      tags: ["Playlists"],
      operationId: "createPlaylist",
      summary: "Create a playlist",
      description: "Editor role.",
      security: member,
      responses: { 201: ok("All playlists after create.", { type: "array", items: ref("Playlist") }), 401: errorResponses[401], 403: errorResponses[403], 500: errorResponses[500] },
    },
  },
  "/playlists/page": {
    get: {
      tags: ["Playlists"],
      operationId: "listPlaylistPage",
      summary: "List playlists (paged)",
      security: member,
      parameters: pageParams,
      responses: { 200: ok("One page of playlist summaries.", ref("PlaylistPage")), 400: errorResponses[400], 401: errorResponses[401], 500: errorResponses[500] },
    },
  },
  "/playlists/{id}": {
    parameters: [uuidPath("id", "Playlist id.")],
    patch: {
      tags: ["Playlists"],
      operationId: "updatePlaylist",
      summary: "Rename a playlist or replace its items",
      description: "Editor role. Send name, items, or both.",
      security: member,
      requestBody: jsonBody({
        type: "object",
        additionalProperties: false,
        properties: {
          name: { type: "string" },
          items: {
            type: "array",
            items: {
              type: "object",
              required: ["screenId", "durationSec", "transition"],
              properties: {
                screenId: { type: "string", format: "uuid" },
                durationSec: { type: "integer", minimum: 1 },
                transition: { type: "string", enum: ["fade", "slide", "none"] },
              },
            },
          },
        },
      }),
      responses: { 200: ok("All playlists after update.", { type: "array", items: ref("Playlist") }), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 500: errorResponses[500] },
    },
    delete: {
      tags: ["Playlists"],
      operationId: "deletePlaylist",
      summary: "Delete a playlist",
      description: "Editor role.",
      security: member,
      responses: { 200: ok("All playlists after delete.", { type: "array", items: ref("Playlist") }), 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 500: errorResponses[500] },
    },
  },
  "/playlists/{id}/items": {
    parameters: [uuidPath("id", "Playlist id.")],
    get: {
      tags: ["Playlists"],
      operationId: "listPlaylistItems",
      summary: "List a playlist's items",
      security: member,
      responses: { 200: ok("Items of the playlist.", { type: "object", required: ["items"], properties: { items: { type: "array", items: ref("PlaylistItem") } } }), 400: errorResponses[400], 401: errorResponses[401], 404: errorResponses[404], 500: errorResponses[500] },
    },
  },
  "/schedules": {
    get: {
      tags: ["Schedules"],
      operationId: "listSchedules",
      summary: "Schedule rules for many screens",
      description: "One request for many screens. Ids outside your organization are ignored.",
      security: member,
      parameters: [queryParam("screenIds", "Comma-separated screen ids.")],
      responses: {
        200: ok("Rules keyed by screen id.", {
          type: "object",
          required: ["rules"],
          properties: { rules: { type: "object", additionalProperties: { type: "array", items: ref("ScheduleRule") } } },
        }),
        400: errorResponses[400],
        401: errorResponses[401],
        500: errorResponses[500],
      },
    },
  },
  "/templates": {
    get: {
      tags: ["Templates"],
      operationId: "listTemplates",
      summary: "List saved layouts (paged)",
      security: member,
      parameters: pageParams,
      responses: { 200: ok("One page of templates.", pageOf(ref("Template"))), 400: errorResponses[400], 401: errorResponses[401], 500: errorResponses[500] },
    },
    post: {
      tags: ["Templates"],
      operationId: "createTemplate",
      summary: "Save a layout as a template",
      description: "Editor role.",
      security: member,
      requestBody: jsonBody({
        type: "object",
        required: ["name", "zones"],
        additionalProperties: false,
        properties: { name: { type: "string" }, zones: { type: "array", items: ref("Zone") } },
      }),
      responses: { 201: ok("Templates after create.", pageOf(ref("Template"))), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 500: errorResponses[500] },
    },
  },
  "/templates/{id}": {
    parameters: [uuidPath("id", "Template id.")],
    delete: {
      tags: ["Templates"],
      operationId: "deleteTemplate",
      summary: "Delete a template",
      description: "Editor role.",
      security: member,
      responses: { 200: ok("Templates after delete.", pageOf(ref("Template"))), 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 500: errorResponses[500] },
    },
  },
  "/team": {
    get: {
      tags: ["Team"],
      operationId: "listTeam",
      summary: "List members and pending invites",
      description: "Owner role.",
      security: member,
      responses: { 200: ok("Members and invites.", { type: "object", properties: { members: { type: "array", items: ref("TeamMember") }, invites: { type: "array", items: ref("TeamInvite") } } }), 401: errorResponses[401], 403: errorResponses[403], 500: errorResponses[500] },
    },
    post: {
      tags: ["Team"],
      operationId: "inviteTeamMember",
      summary: "Invite a member",
      description: "Owner role. Invite as admin, editor, or viewer (not owner).",
      security: member,
      requestBody: jsonBody({
        type: "object",
        required: ["email", "role", "locationScope"],
        additionalProperties: false,
        properties: {
          email: { type: "string", format: "email" },
          role: { type: "string", enum: ["admin", "editor", "viewer"] },
          locationScope: { type: "string", description: "'all' or one location name." },
        },
      }),
      responses: { 200: ok("Members, invites, and the invite token.", { type: "object", properties: { members: { type: "array", items: ref("TeamMember") }, invites: { type: "array", items: ref("TeamInvite") }, inviteToken: { type: "string" } } }), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 429: errorResponses[429], 500: errorResponses[500] },
    },
    patch: {
      tags: ["Team"],
      operationId: "updateTeamMember",
      summary: "Change a member's role or location scope",
      description: "Owner role. Send userId plus role and/or locationScope.",
      security: member,
      requestBody: jsonBody({
        type: "object",
        required: ["userId"],
        additionalProperties: false,
        properties: {
          userId: { type: "string", format: "uuid" },
          role: { type: "string", enum: ["admin", "editor", "viewer"] },
          locationScope: { type: "string" },
        },
      }),
      responses: { 200: ok("Members after update.", { type: "array", items: ref("TeamMember") }), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 404: errorResponses[404], 500: errorResponses[500] },
    },
    delete: {
      tags: ["Team"],
      operationId: "removeTeamMember",
      summary: "Remove a member",
      description: "Owner role.",
      security: member,
      parameters: [queryParam("userId", "Member user id.", { type: "string", format: "uuid" })],
      responses: { 200: ok("Members after removal.", { type: "array", items: ref("TeamMember") }), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 500: errorResponses[500] },
    },
  },
  "/activity": {
    get: {
      tags: ["Activity"],
      operationId: "getActivity",
      summary: "Screen status, alerts, and recent activity",
      security: member,
      responses: { 200: ok("Dashboard snapshot.", ref("Activity")), 401: errorResponses[401], 500: errorResponses[500] },
    },
  },
  "/activity/settings": {
    patch: {
      tags: ["Activity"],
      operationId: "updateActivitySettings",
      summary: "Change alert settings",
      description: "Editor role. Each key is true or false.",
      security: member,
      requestBody: jsonBody({
        type: "object",
        additionalProperties: false,
        properties: {
          offline: { type: "boolean" },
          empty: { type: "boolean" },
          sold: { type: "boolean" },
        },
      }),
      responses: { 200: ok("Saved alert settings.", ref("AlertSettings")), 400: errorResponses[400], 401: errorResponses[401], 403: errorResponses[403], 500: errorResponses[500] },
    },
  },
  "/player/pairing-code": {
    post: {
      tags: ["Player"],
      operationId: "requestPairingCode",
      summary: "TV asks for a pairing code",
      description: "No login. The TV keeps `secret` and polls /player/poll with it.",
      security: [],
      responses: { 200: ok("Code to show on the TV, and the secret to keep.", { type: "object", required: ["code", "secret"], properties: { code: { type: "string" }, secret: { type: "string" } } }), 429: errorResponses[429], 500: errorResponses[500] },
    },
  },
  "/player/poll": {
    post: {
      tags: ["Player"],
      operationId: "pollPairing",
      summary: "TV checks whether it was paired",
      description: "No login. When status is paired, `token` is the device token for /player/content.",
      security: [],
      requestBody: jsonBody({
        type: "object",
        required: ["code", "secret"],
        additionalProperties: false,
        properties: { code: { type: "string" }, secret: { type: "string" } },
      }),
      responses: { 200: ok("Pairing status.", ref("PairingPoll")), 400: errorResponses[400], 429: errorResponses[429], 500: errorResponses[500] },
    },
  },
  "/player/content": {
    post: {
      tags: ["Player"],
      operationId: "getPlayerContent",
      summary: "TV fetches what to show",
      description: "No login. Send the device token. Returns null data when the token is unknown.",
      security: [],
      requestBody: jsonBody({
        type: "object",
        required: ["token"],
        additionalProperties: false,
        properties: { token: { type: "string" } },
      }),
      responses: { 200: ok("Content for the screen, or null.", { oneOf: [ref("PlayerContent"), { type: "null" }] }), 400: errorResponses[400], 500: errorResponses[500] },
    },
  },
};

export const OPENAPI_DOCUMENT = {
  openapi: "3.0.3",
  info: {
    title: "MenuLoop API",
    version: "1.0.0",
    description:
      "Dashboard and TV player API. Responses are `{ data }` on success and `{ error: { message } }` on failure. " +
      "Use the signed-in session cookie for staff routes. Player routes are anonymous and use the device token.",
  },
  servers: [{ url: "/api/v1", description: "Current version" }],
  tags: Object.entries(tags).map(([name, description]) => ({ name, description })),
  security: member,
  paths,
  components: {
    securitySchemes: {
      cookieAuth: {
        type: "apiKey",
        in: "cookie",
        name: "sb-auth-token",
        description: "Supabase session cookie set by /auth/sign-in. The name in your browser may include the project ref.",
      },
    },
    schemas,
    responses,
  },
} as const;
