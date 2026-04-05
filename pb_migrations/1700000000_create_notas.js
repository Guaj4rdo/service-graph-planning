/// <reference path="../pb_data/types.d.ts" />

migrate(
  (app) => {
    const usersCollection = app.findCollectionByNameOrId("users");

    const collection = new Collection({
      name: "notas",
      type: "base",
      system: false,
      fields: [
        {
          name: "user",
          type: "relation",
          required: true,
          collectionId: usersCollection.id,
          cascadeDelete: true,
          maxSelect: 1,
        },
        {
          name: "nombre",
          type: "text",
          required: true,
          options: {
            min: 1,
            max: 255,
          },
        },
        {
          name: "canvas_snapshot",
          type: "json",
          required: false,
          options: {
            maxSize: 10485760,
          },
        },
        {
          name: "updated_at",
          type: "date",
          required: false,
        },
      ],
      indexes: ['CREATE INDEX idx_notas_user ON notas (user)'],
      listRule: '@request.auth.id = user',
      viewRule: '@request.auth.id = user',
      createRule: '@request.auth.id = user',
      updateRule: '@request.auth.id = user',
      deleteRule: '@request.auth.id = user',
    });

    app.save(collection);
  },
  (app) => {
    const collection = app.findCollectionByNameOrId("notas");
    app.delete(collection);
  }
);
