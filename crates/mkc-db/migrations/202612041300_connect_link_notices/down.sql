DROP TRIGGER connect_links_live_notice_update ON connect_links;
DROP TRIGGER connect_links_live_notice_insert ON connect_links;
DROP FUNCTION mkc_connect_link_live_notice();
DROP TRIGGER connect_links_notice_sequence ON connect_links;
DROP FUNCTION mkc_connect_link_notice_sequence();
ALTER TABLE connect_links DROP COLUMN notice_sequence;
