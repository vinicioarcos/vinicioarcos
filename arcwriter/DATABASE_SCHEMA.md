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

Eliminación recuperable con `deleted_at`. `revision` cambia solo cuando cambia `content`. Aún no hay interfaz para invitar miembros.

## Planificado (sin migración todavía)

| Fase | Tablas | Relaciones principales |
|---|---|---|
| 1-6 | workspaces, manuscripts | workspaces 1─n projects; projects 1─n manuscripts 1─n document_nodes |
| 2 | document_versions, references, citations, reference_collections, research_files, annotations, tasks, document_comments | citations une references con document_nodes; annotations pertenece a research_files |
| 3 | knowledge_entities, knowledge_relationships, ai_conversations, ai_messages, ai_usage, embeddings | embeddings con `vector` e índice HNSW, filtrados por project_id |
| 4 | datasets, code_blocks | ligados a project_id y document_nodes |
| 5 | publication_templates, exports | exports referencia el archivo en Storage |
| 6 | activity_logs | solo inserción |

Cada tabla llevará `project_id` indexado, RLS con `has_project_role` y, si es contenido del usuario, `deleted_at`. `references` es palabra reservada en SQL: la tabla se llamará `bibliography_references`.
