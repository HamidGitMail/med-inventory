-- Fix custom label functions to match actual CustomLabel schema (labelKey/labelValue).
drop function if exists hb_custom_labels_list(text);
drop function if exists hb_custom_label_save(text,text,text,text,text,text,numeric,numeric,boolean,boolean,text,text,text,integer);
drop function if exists hb_custom_label_delete(text,text);

create or replace function hb_custom_labels_list(p_shop_id text)
returns table(id text, label_key text, label_value text)
language sql stable as $$
  select id, "labelKey", "labelValue" from "CustomLabel" where "shopId"=p_shop_id order by "labelKey" asc;
$$;

create or replace function hb_custom_label_save(p_shop_id text, p_id text, p_key text, p_value text)
returns jsonb language plpgsql as $$
declare v_id text := nullif(btrim(coalesce(p_id,'')),''); v_key text := btrim(coalesce(p_key,''));
begin
  if v_key = '' then return jsonb_build_object('ok',false,'code','name_required'); end if;
  if v_id is null then
    insert into "CustomLabel"(id,"shopId","labelKey","labelValue") values (gen_random_uuid()::text,p_shop_id,v_key,nullif(btrim(coalesce(p_value,'')),''))
    on conflict ("shopId","labelKey") do update set "labelValue"=excluded."labelValue"
    returning id into v_id;
  else
    update "CustomLabel" set "labelKey"=v_key, "labelValue"=nullif(btrim(coalesce(p_value,'')),'') where id=v_id and "shopId"=p_shop_id;
    if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
  end if;
  return jsonb_build_object('ok',true,'id',v_id);
exception when unique_violation then return jsonb_build_object('ok',false,'code','duplicate_name');
end;
$$;

create or replace function hb_custom_label_delete(p_shop_id text, p_id text)
returns jsonb language plpgsql as $$
begin
  delete from "CustomLabel" where id=p_id and "shopId"=p_shop_id;
  if not found then return jsonb_build_object('ok',false,'code','not_found'); end if;
  return jsonb_build_object('ok',true);
end;
$$;
