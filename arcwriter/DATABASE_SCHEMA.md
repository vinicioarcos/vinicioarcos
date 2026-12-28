# Esquema de datos

## Aplicado: `supabase/migrations/20261227000000_phase1.sql`

```
auth.users 1─1 profiles
auth.users 1─n projects 1─n document_nodes (árbol por parent_id)
projects n─n auth.users  vía project_members (owner, coauthor, editor, reviewer, reader)
projects 1─n writing_sessions (por usuario y día)
```

| Operación | Roles |
|---|---|
| Leer proyecto y documentos | todos los miembros |
| Editar documentos | owner, coauthor, editor |
| Borrar definitivamente documentos | owner, coauthor |
| Editar metadatos | owner, coauthor |
| Eliminar, restaurar, gestionar miembros | owner |

Eliminación recuperable con `deleted_at`. `revision` cambia solo cuando cambia `content`.

## Aplicado: `supabase/migrations/20261227120000_phase2.sql`

- `document_nodes`: nuevas columnas `assignee`, `start_date`, `due_date`.
- `bibliography_references`: CSL JSON, etiquetas, notas, origen; eliminación recuperable. Editan owner, coauthor y editor.
- `document_versions`: inmutables (sin permiso de actualización); solo owner puede borrarlas.
- Sin tabla `citations`: se derivan del contenido. Las colecciones se resuelven con etiquetas.

## Aplicado: `supabase/migrations/20261228000000_library.sql`

- `research_files`: metadatos de archivos y enlaces; referencia opcional; eliminación recuperable.
- `annotations`: página, tipo, rectángulos relativos a la página, texto citado y comentario.
- Bucket privado `research`, ruta `{project_id}/{file_id}`, con políticas por rol del proyecto y límite de 20 MB.

## Aplicado: `supabase/migrations/20261228120000_phase3.sql`

- `knowledge_entries`: entradas por proyecto, con referencia opcional y borrado recuperable.
- `ai_usage`: gasto por usuario. Solo lectura e inserción; sin editar ni borrar, y la fecha la pone la base.
- `document_versions.origin` admite `ai`.

## Aplicado: `supabase/migrations/20261229000000_collaboration.sql`

- `collab_updates`: cambios de Yjs por documento (base64), solo inserción; un único estado inicial por documento; publicada en Realtime.
- Funciones `share_project` (solo propietario) y `list_members`.

## Aplicado: `supabase/migrations/20261229120000_hardening.sql`

- `project_id` inmutable en referencias, archivos, anotaciones y conocimiento.
- `collab_updates`: solo base64 y borrado por el propietario.
- Control de ciclos también al insertar documentos.

## Planificado (sin migración todavía)

| Fase | Tablas | Relaciones principales |
|---|---|---|
| 1-6 | workspaces, manuscripts | workspaces 1─n projects; projects 1─n manuscripts 1─n document_nodes |
| 2 | tasks, document_comments | |
| 5 | publication_templates, exports | exports referencia el archivo en Storage |
| 6 | activity_logs | solo inserción |

La fase 4 no necesitó tablas: el código y sus resultados viven en el contenido del documento (`codeBlock`, `codeOutput`) y los datos son archivos de la biblioteca (`research_files`). Las tablas `datasets` y `code_blocks` se crearán si hace falta consultarlos entre documentos.

Cada tabla llevará `project_id` indexado, RLS con `has_project_role` y, si es contenido del usuario, `deleted_at`.
