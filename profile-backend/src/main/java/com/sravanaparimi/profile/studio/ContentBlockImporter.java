package com.sravanaparimi.profile.studio;

import java.io.IOException;
import java.io.InputStream;
import java.sql.Connection;
import java.sql.SQLException;
import java.util.UUID;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * One-time import behind Flyway V16: the bundled site content ({@code seed/portfolio.json}, exported
 * from the UI's own data by {@code profile-ui/scripts/export-portfolio.mjs}) becomes published
 * blocks (draft empty), each with revision 1. It deliberately does not read the legacy {@code
 * site_state} revision, which is older than what the site serves. Runs on the migration's own
 * connection.
 */
public final class ContentBlockImporter {
  static final String SEED = "/seed/portfolio.json";

  private ContentBlockImporter() {}

  /** Returns how many blocks were created; 0 if blocks already exist. */
  public static int importPublished(Connection c) throws SQLException {
    try (var st = c.createStatement();
        var rs = st.executeQuery("SELECT count(*) FROM content_block")) {
      rs.next();
      if (rs.getLong(1) > 0) return 0;
    }
    var json = JsonMapper.builder().build();
    JsonNode doc;
    try (InputStream in = ContentBlockImporter.class.getResourceAsStream(SEED)) {
      if (in == null) throw new IllegalStateException("Missing classpath resource " + SEED);
      doc = json.readTree(in);
    } catch (IOException e) {
      throw new IllegalStateException("Cannot read " + SEED, e);
    }
    var parts = new BlockSplitter(new SchemaRegistry(json)).split(doc);
    try (var block =
            c.prepareStatement(
                "INSERT INTO content_block(id,type,collection,slug,position,published,published_at)"
                    + " VALUES (?,?,?,?,?,?::jsonb,now())");
        var revision =
            c.prepareStatement(
                "INSERT INTO content_block_revision(block_id,rev,data) VALUES (?,1,?::jsonb)")) {
      for (var p : parts) {
        UUID id = UUID.randomUUID();
        String data = json.writeValueAsString(p.data());
        block.setObject(1, id);
        block.setString(2, p.type());
        block.setString(3, p.collection());
        block.setString(4, p.slug());
        block.setInt(5, p.position());
        block.setString(6, data);
        block.addBatch();
        revision.setObject(1, id);
        revision.setString(2, data);
        revision.addBatch();
      }
      block.executeBatch();
      revision.executeBatch();
    }
    return parts.size();
  }
}
