-- Traffic collector table (api/collect.js). One row per event.
-- There is no column for an IP address or a user agent, by design.
CREATE TABLE IF NOT EXISTS events (
  id           bigserial PRIMARY KEY,
  ts           timestamptz NOT NULL,           -- rounded down to the hour, UTC
  name         text NOT NULL,
  city         text,
  route        text,
  stop         text,
  lang         text,
  type         text,
  utm_source   text,
  utm_medium   text,
  utm_campaign text,
  platform     text NOT NULL DEFAULT 'web',    -- 'web' | 'ios-app'
  device       text NOT NULL,                  -- 'phone' | 'tablet' | 'desktop'
  referrer     text,                           -- host only
  country      char(2),                        -- from the edge header, never the IP
  is_bot       boolean NOT NULL DEFAULT false,
  visitor      char(16) NOT NULL,              -- daily-rotating hash
  visit        text                            -- random id of one page load
);

CREATE INDEX IF NOT EXISTS events_city_ts_idx ON events (city, ts);
CREATE INDEX IF NOT EXISTS events_ts_idx ON events (ts);
