\set ON_ERROR_STOP off
\pset tuples_only on
\pset format unaligned

-- helpers -------------------------------------------------------------------
create schema test;
grant usage on schema test to authenticated, anon, service_role;
create function test.chk(label text, ok boolean) returns text language sql as
$$ select case when ok then 'PASS  ' else 'FAIL  ' end || label $$;
-- run a statement as the current role; PASS if it raises OR touches 0 rows (i.e. it was denied)
create function test.denied(label text, stmt text) returns text language plpgsql as $$
declare n int;
begin
  execute stmt; get diagnostics n = row_count;
  return case when n = 0 then 'PASS  ' else 'FAIL  ' end || label || ' (statement succeeded, rows=' || n || ')';
exception when others then return 'PASS  ' || label;
end $$;
-- PASS only if it succeeds and touches at least 1 row
create function test.allowed(label text, stmt text) returns text language plpgsql as $$
declare n int;
begin
  execute stmt; get diagnostics n = row_count;
  return case when n > 0 then 'PASS  ' else 'FAIL  ' end || label || case when n = 0 then ' (0 rows)' else '' end;
exception when others then return 'FAIL  ' || label || ' (' || sqlerrm || ')';
end $$;
grant execute on all functions in schema test to authenticated, anon, service_role;

-- fixtures (as superuser) ---------------------------------------------------
insert into auth.users(id, email) values
 ('00000000-0000-0000-0000-0000000000a1','admin@hance.test'),
 ('00000000-0000-0000-0000-0000000000f1','f1@hance.test'),
 ('00000000-0000-0000-0000-0000000000f2','f2@hance.test'),
 ('00000000-0000-0000-0000-0000000000c1','ca1@acme.test'),
 ('00000000-0000-0000-0000-0000000000c2','cb1@beta.test'),
 ('00000000-0000-0000-0000-0000000000c3','cc1@unpaid.test'),
 ('00000000-0000-0000-0000-0000000000e1','stranger@evil.test'),
 ('00000000-0000-0000-0000-0000000000e2','new@acme.test');
insert into public.clients(id,name,status,subscription_status,stripe_customer_id) values
 ('aaaaaaaa-0000-0000-0000-000000000001','Acme','active','active','cus_acme'),
 ('bbbbbbbb-0000-0000-0000-000000000002','Beta','active','active','cus_beta'),
 ('cccccccc-0000-0000-0000-000000000003','Unpaid Co','onboarding',null,null);
update public.profiles set role='admin' where id='00000000-0000-0000-0000-0000000000a1';
update public.profiles set role='freelancer' where id in ('00000000-0000-0000-0000-0000000000f1','00000000-0000-0000-0000-0000000000f2');
update public.profiles set role='client', client_id='aaaaaaaa-0000-0000-0000-000000000001' where id='00000000-0000-0000-0000-0000000000c1';
update public.profiles set role='client', client_id='bbbbbbbb-0000-0000-0000-000000000002' where id='00000000-0000-0000-0000-0000000000c2';
update public.profiles set role='client', client_id='cccccccc-0000-0000-0000-000000000003' where id='00000000-0000-0000-0000-0000000000c3';
insert into public.requests(id,client_id,title,status,assignee_id) values
 ('10000000-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001','Acme ads','in_progress','00000000-0000-0000-0000-0000000000f1'),
 ('10000000-0000-0000-0000-000000000002','aaaaaaaa-0000-0000-0000-000000000001','Acme LP','new',null),
 ('10000000-0000-0000-0000-000000000003','bbbbbbbb-0000-0000-0000-000000000002','Beta ads','in_progress','00000000-0000-0000-0000-0000000000f2'),
 ('10000000-0000-0000-0000-000000000004','bbbbbbbb-0000-0000-0000-000000000002','Beta emails','in_progress','00000000-0000-0000-0000-0000000000f1');
insert into public.messages(client_id,request_id,author_id,body,internal) values
 ('aaaaaaaa-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000c1','acme public',false),
 ('aaaaaaaa-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000f1','acme internal',true),
 ('bbbbbbbb-0000-0000-0000-000000000002',null,'00000000-0000-0000-0000-0000000000c2','beta general',false),
 ('bbbbbbbb-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-0000000000f2','beta internal',true);
insert into public.assets(client_id,request_id,name,path,kind) values
 ('aaaaaaaa-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','logo.png','aaaaaaaa-0000-0000-0000-000000000001/x1-logo.png','brand'),
 ('bbbbbbbb-0000-0000-0000-000000000002',null,'logo.png','bbbbbbbb-0000-0000-0000-000000000002/x2-logo.png','brand');
insert into storage.objects(bucket_id,name) values
 ('assets','aaaaaaaa-0000-0000-0000-000000000001/x1-logo.png'),
 ('assets','bbbbbbbb-0000-0000-0000-000000000002/x2-logo.png');
insert into public.invoices(id,client_id,amount_paid) values
 ('in_a','aaaaaaaa-0000-0000-0000-000000000001',100),('in_b','bbbbbbbb-0000-0000-0000-000000000002',200);
insert into public.stripe_events(id,type) values ('evt_1','x');

\echo ===== ADMIN
begin; set local role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',true);
select test.chk('admin sees all 4 requests', (select count(*) from requests) = 4);
select test.chk('admin sees all 3 clients',  (select count(*) from clients) = 3);
select test.chk('admin sees all 4 messages', (select count(*) from messages) = 4);
select test.allowed('admin can assign an unassigned request to a freelancer', $$update requests set assignee_id='00000000-0000-0000-0000-0000000000f2' where id='10000000-0000-0000-0000-000000000002'$$);
select test.denied('admin cannot assign a request to a client user', $$update requests set assignee_id='00000000-0000-0000-0000-0000000000c1' where id='10000000-0000-0000-0000-000000000002'$$);
select test.denied('admin cannot edit stripe fields from a session', $$update clients set stripe_customer_id='cus_hack' where name='Acme'$$);
select test.allowed('admin can change a client plan', $$update clients set plan='growth' where name='Acme'$$);
select test.chk('audit log recorded the changes', (select count(*) from audit_log where table_name='requests' and action='UPDATE') >= 1);
select test.denied('admin cannot rewrite the audit log', $$update audit_log set action='x'$$);
select test.denied('admin cannot delete from the audit log', $$delete from audit_log$$);
select test.denied('admin cannot read stripe_events', $$select 1 from stripe_events$$);
select test.denied('admin cannot demote themselves', $$select admin_set_role('00000000-0000-0000-0000-0000000000a1','client',null)$$);
select test.denied('admin cannot edit a message', $$update messages set body='edited'$$);
rollback;

\echo ===== CLIENT: Acme (paid)
begin; set local role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000c1',true);
select test.chk('sees only Acme requests (2)', (select count(*) from requests) = 2 and not exists(select 1 from requests where client_id <> 'aaaaaaaa-0000-0000-0000-000000000001'));
select test.chk('sees only own client row', (select count(*) from clients) = 1);
select test.chk('sees only public Acme messages (1, no internal, no Beta)', (select count(*) from messages) = 1 and not exists(select 1 from messages where internal));
select test.chk('sees only own assets (1)', (select count(*) from assets) = 1);
select test.chk('sees only own invoices (1)', (select count(*) from invoices) = 1);
select test.chk('sees only own profile row', (select count(*) from profiles) = 1);
select test.chk('people view shows no Beta users', not exists(select 1 from people where client_id = 'bbbbbbbb-0000-0000-0000-000000000002'));
select test.denied('cannot read audit log', $$select 1 from audit_log$$);
select test.denied('cannot read invites', $$select 1 from invites$$);
select test.denied('cannot read stripe_events', $$select 1 from stripe_events$$);
select test.denied('cannot give themselves a role', $$update profiles set role='admin' where id=auth.uid()$$);
select test.denied('cannot attach themselves to Beta', $$update profiles set client_id='bbbbbbbb-0000-0000-0000-000000000002' where id=auth.uid()$$);
select test.denied('cannot change own plan', $$update clients set plan='scale'$$);
select test.denied('cannot mark themselves paid', $$update clients set subscription_status='active'$$);
select test.denied('cannot set stripe customer id', $$update clients set stripe_customer_id='cus_beta'$$);
select test.allowed('can save onboarding brand info', $$update clients set brand='{"voice":"bold"}', onboarding_step=3$$);
select test.denied('cannot touch Beta client row', $$update clients set name='pwned' where id='bbbbbbbb-0000-0000-0000-000000000002'$$);
select test.allowed('can create a request for own company', $$insert into requests(client_id,title) values ('aaaaaaaa-0000-0000-0000-000000000001','New ad')$$);
select test.denied('cannot create a request for Beta', $$insert into requests(client_id,title) values ('bbbbbbbb-0000-0000-0000-000000000002','x')$$);
select test.denied('cannot create a request already marked done', $$insert into requests(client_id,title,status) values ('aaaaaaaa-0000-0000-0000-000000000001','x','done')$$);
select test.denied('cannot create a request pre-assigned', $$insert into requests(client_id,title,assignee_id) values ('aaaaaaaa-0000-0000-0000-000000000001','x','00000000-0000-0000-0000-0000000000f1')$$);
select test.denied('cannot approve work that is not in review', $$update requests set status='done' where id='10000000-0000-0000-0000-000000000001'$$);
select test.denied('cannot edit request title', $$update requests set title='hijack' where id='10000000-0000-0000-0000-000000000001'$$);
select test.denied('cannot reassign a request', $$update requests set assignee_id=null where id='10000000-0000-0000-0000-000000000001'$$);
select test.denied('cannot touch Beta requests', $$update requests set status='done' where id='10000000-0000-0000-0000-000000000003'$$);
select test.allowed('can send a normal message', $$insert into messages(client_id,request_id,author_id,body) values ('aaaaaaaa-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',auth.uid(),'hi')$$);
select test.denied('cannot send an internal message', $$insert into messages(client_id,author_id,body,internal) values ('aaaaaaaa-0000-0000-0000-000000000001',auth.uid(),'x',true)$$);
select test.denied('cannot send as someone else', $$insert into messages(client_id,author_id,body) values ('aaaaaaaa-0000-0000-0000-000000000001','00000000-0000-0000-0000-0000000000f1','x')$$);
select test.denied('cannot post into Beta thread', $$insert into messages(client_id,author_id,body) values ('bbbbbbbb-0000-0000-0000-000000000002',auth.uid(),'x')$$);
select test.denied('cannot pin an Acme message to a Beta request', $$insert into messages(client_id,request_id,author_id,body) values ('aaaaaaaa-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000003',auth.uid(),'x')$$);
select test.denied('cannot edit messages', $$update messages set body='x'$$);
select test.denied('cannot delete messages', $$delete from messages$$);
select test.denied('cannot create invites', $$select create_invite('a@b.co','client','aaaaaaaa-0000-0000-0000-000000000001')$$);
select test.denied('cannot change roles', $$select admin_set_role('00000000-0000-0000-0000-0000000000e1','admin',null)$$);
select test.allowed('can register an upload in own folder', $$insert into assets(client_id,name,path,uploaded_by) values ('aaaaaaaa-0000-0000-0000-000000000001','a.png','aaaaaaaa-0000-0000-0000-000000000001/y-a.png',auth.uid())$$);
select test.denied('cannot register an upload in the Beta folder', $$insert into assets(client_id,name,path,uploaded_by) values ('bbbbbbbb-0000-0000-0000-000000000002','a.png','bbbbbbbb-0000-0000-0000-000000000002/y-a.png',auth.uid())$$);
select test.denied('cannot point an Acme asset path into Beta folder', $$insert into assets(client_id,name,path,uploaded_by) values ('aaaaaaaa-0000-0000-0000-000000000001','a.png','bbbbbbbb-0000-0000-0000-000000000002/z.png',auth.uid())$$);
select test.denied('cannot upload a "deliverable"', $$insert into assets(client_id,name,path,kind,uploaded_by) values ('aaaaaaaa-0000-0000-0000-000000000001','a.png','aaaaaaaa-0000-0000-0000-000000000001/d.png','deliverable',auth.uid())$$);
select test.denied('cannot delete assets', $$delete from assets$$);
select test.chk('storage: can read own file only', (select count(*) from storage.objects) = 1 and (select name from storage.objects) like 'aaaaaaaa%');
select test.allowed('storage: can upload into own folder', $$insert into storage.objects(bucket_id,name) values ('assets','aaaaaaaa-0000-0000-0000-000000000001/new.png')$$);
select test.denied('storage: cannot upload into Beta folder', $$insert into storage.objects(bucket_id,name) values ('assets','bbbbbbbb-0000-0000-0000-000000000002/new.png')$$);
select test.denied('storage: cannot delete files', $$delete from storage.objects$$);
rollback;

\echo ===== CLIENT: approving reviewed work
begin; update requests set status='review' where id='10000000-0000-0000-0000-000000000001';
set local role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000c1',true);
select test.allowed('client can approve work that is in review', $$update requests set status='done' where id='10000000-0000-0000-0000-000000000001'$$);
select test.allowed('client can leave feedback on own request', $$insert into feedback(request_id,client_id,author_id,rating,body) values ('10000000-0000-0000-0000-000000000001','aaaaaaaa-0000-0000-0000-000000000001',auth.uid(),5,'great')$$);
select test.denied('client cannot leave feedback on a Beta request', $$insert into feedback(request_id,client_id,author_id,rating) values ('10000000-0000-0000-0000-000000000003','aaaaaaaa-0000-0000-0000-000000000001',auth.uid(),1)$$);
rollback;
begin; update requests set status='review' where id='10000000-0000-0000-0000-000000000001';
set local role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000c1',true);
select test.allowed('client can send reviewed work back for changes', $$update requests set status='in_progress' where id='10000000-0000-0000-0000-000000000001'$$);
rollback;

\echo ===== CLIENT: Unpaid Co
begin; set local role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000c3',true);
select test.denied('unpaid client cannot create requests', $$insert into requests(client_id,title) values ('cccccccc-0000-0000-0000-000000000003','x')$$);
select test.chk('unpaid client still sees own (empty) workspace', (select count(*) from clients) = 1 and (select count(*) from requests) = 0);
rollback;

\echo ===== FREELANCER f1 (assigned to Acme r1 and Beta r4)
begin; set local role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f1',true);
select test.chk('sees exactly the 2 assigned requests', (select count(*) from requests) = 2 and not exists(select 1 from requests where assignee_id is distinct from auth.uid()));
select test.chk('cannot read clients table (billing data)', (select count(*) from clients) = 0);
select test.chk('can read briefs for the 2 clients they work on', (select count(*) from client_briefs) = 2);
select test.chk('sees messages only on assigned requests (public + internal on r1 = 2)', (select count(*) from messages) = 2);
select test.chk('sees assets only of assigned requests (1)', (select count(*) from assets) = 1);
select test.denied('cannot read invoices', $$select 1 from invoices$$);
select test.denied('cannot read audit log', $$select 1 from audit_log$$);
select test.allowed('can move assigned work to QA', $$update requests set status='qa' where id='10000000-0000-0000-0000-000000000001'$$);
select test.allowed('can move assigned work to review', $$update requests set status='review' where id='10000000-0000-0000-0000-000000000001'$$);
select test.denied('cannot mark work done themselves', $$update requests set status='done' where id='10000000-0000-0000-0000-000000000001'$$);
select test.denied('cannot change the title', $$update requests set title='x' where id='10000000-0000-0000-0000-000000000001'$$);
select test.denied('cannot reassign work away', $$update requests set assignee_id=null where id='10000000-0000-0000-0000-000000000001'$$);
select test.denied('cannot grab an unassigned request', $$update requests set assignee_id=auth.uid() where id='10000000-0000-0000-0000-000000000002'$$);
select test.denied('cannot touch another freelancer''s request', $$update requests set status='qa' where id='10000000-0000-0000-0000-000000000003'$$);
select test.allowed('can post an internal note on assigned request', $$insert into messages(client_id,request_id,author_id,body,internal) values ('aaaaaaaa-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',auth.uid(),'note',true)$$);
select test.denied('cannot message the client directly (non-internal)', $$insert into messages(client_id,request_id,author_id,body,internal) values ('aaaaaaaa-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',auth.uid(),'x',false)$$);
select test.denied('cannot post on a request not assigned to them', $$insert into messages(client_id,request_id,author_id,body,internal) values ('bbbbbbbb-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003',auth.uid(),'x',true)$$);
select test.allowed('can upload a deliverable to an assigned request', $$insert into assets(client_id,request_id,name,path,kind,uploaded_by) values ('aaaaaaaa-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','final.png','aaaaaaaa-0000-0000-0000-000000000001/final.png','deliverable',auth.uid())$$);
select test.denied('cannot upload a deliverable to someone else''s request', $$insert into assets(client_id,request_id,name,path,kind,uploaded_by) values ('bbbbbbbb-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000003','f.png','bbbbbbbb-0000-0000-0000-000000000002/f.png','deliverable',auth.uid())$$);
select test.chk('storage: can read files of work they are on (1)', (select count(*) from storage.objects) = 1);
select test.allowed('storage: can upload into an assigned client folder', $$insert into storage.objects(bucket_id,name) values ('assets','aaaaaaaa-0000-0000-0000-000000000001/final.png')$$);
select test.denied('storage: cannot upload into a client they do not work for', $$insert into storage.objects(bucket_id,name) values ('assets','cccccccc-0000-0000-0000-000000000003/x.png')$$);
select test.denied('cannot give themselves admin', $$update profiles set role='admin' where id=auth.uid()$$);
select test.allowed('can toggle own availability', $$update profiles set available=false where id=auth.uid()$$);
rollback;

\echo ===== FREELANCER f2
begin; set local role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f2',true);
select test.chk('sees only Beta r3', (select count(*) from requests) = 1);
select test.chk('does not see Acme messages', not exists(select 1 from messages where client_id='aaaaaaaa-0000-0000-0000-000000000001'));
rollback;

\echo ===== STRANGER (signed up, no invite)
begin; set local role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e1',true);
select test.chk('lands with role client and no company', (select role = 'client' and client_id is null from profiles where id = auth.uid()));
select test.chk('sees 0 requests', (select count(*) from requests) = 0);
select test.chk('sees 0 clients', (select count(*) from clients) = 0);
select test.chk('sees 0 messages', (select count(*) from messages) = 0);
select test.chk('sees 0 assets', (select count(*) from assets) = 0);
select test.chk('sees 0 invoices', (select count(*) from invoices) = 0);
select test.chk('sees 0 files in storage', (select count(*) from storage.objects) = 0);
select test.chk('people view lists staff only (no clients)', not exists(select 1 from people where role='client'));
select test.denied('cannot create requests', $$insert into requests(client_id,title) values ('aaaaaaaa-0000-0000-0000-000000000001','x')$$);
select test.denied('cannot upload files', $$insert into storage.objects(bucket_id,name) values ('assets','aaaaaaaa-0000-0000-0000-000000000001/x.png')$$);
select test.denied('cannot promote self', $$update profiles set role='admin' where id=auth.uid()$$);
select test.denied('cannot join a company', $$update profiles set client_id='aaaaaaaa-0000-0000-0000-000000000001' where id=auth.uid()$$);
select test.denied('bogus invite token rejected', $$select accept_invite('not-a-real-token')$$);
select test.denied('empty invite token rejected', $$select accept_invite('')$$);
rollback;

\echo ===== NOT LOGGED IN (anon)
begin; set local role anon;
select test.denied('anon cannot read requests', $$select 1 from requests$$);
select test.denied('anon cannot read profiles', $$select 1 from profiles$$);
select test.denied('anon cannot read people view', $$select 1 from people$$);
select test.denied('anon cannot call accept_invite', $$select accept_invite('x')$$);
rollback;


\echo ===== WAITING LIST
begin; set local role anon;
select test.allowed('public visitor can join the waiting list', $$insert into waitlist(name,email,store_url,interest) values ('Sam','Sam@Brand.com','brand.com','all')$$);
select test.denied('same email in different case is rejected', $$insert into waitlist(name,email) values ('Sam again','SAM@brand.com')$$);
select test.denied('invalid email is rejected', $$insert into waitlist(name,email) values ('X','not-an-email')$$);
select test.denied('empty name is rejected', $$insert into waitlist(name,email) values ('   ','a@b.co')$$);
select test.denied('unknown interest value is rejected', $$insert into waitlist(name,email,interest) values ('X','x@b.co','hack')$$);
select test.denied('oversized name is rejected', format($$insert into waitlist(name,email) values (%L,'big@b.co')$$, repeat('a',500)));
select test.denied('visitor cannot choose their own created_at', $$insert into waitlist(name,email,created_at) values ('X','t@b.co','2000-01-01')$$);
select test.denied('visitor cannot choose their own id', $$insert into waitlist(id,name,email) values (gen_random_uuid(),'X','i@b.co')$$);
select test.denied('visitor cannot read the list', $$select 1 from waitlist$$);
select test.denied('visitor cannot change the list', $$update waitlist set name='x'$$);
select test.denied('visitor cannot delete from the list', $$delete from waitlist$$);
rollback;
begin; insert into waitlist(name,email) values ('Lee','lee@brand.com');
set local role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000c1',true);
select test.chk('a client cannot read the waiting list', (select count(*) from waitlist) = 0);
select test.chk('a client cannot see the waitlist through any column grant', not has_column_privilege('authenticated','public.waitlist','email','select') or (select count(*) from waitlist) = 0);
select test.denied('a client cannot edit the list', $$update waitlist set name='x'$$);
rollback;
begin; insert into waitlist(name,email) values ('Lee','lee@brand.com');
set local role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000f1',true);
select test.chk('a freelancer cannot read the waiting list', (select count(*) from waitlist) = 0);
rollback;
begin; insert into waitlist(name,email) values ('Lee','lee@brand.com');
set local role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',true);
select test.chk('admin can read the waiting list', (select count(*) from waitlist) = 1);
select test.denied('admin cannot edit entries from a session', $$update waitlist set name='x'$$);
rollback;
begin; insert into waitlist(name,email,store_url) values ('  Pat  ','  PAT@Brand.com ','   ');
select test.chk('names and emails are tidied on the way in', (select email = 'pat@brand.com' and name = 'Pat' and store_url is null from waitlist));
rollback;

\echo ===== INVITE FLOW
begin; set local role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',true);
select set_config('test.tok', create_invite('new@acme.test','client','aaaaaaaa-0000-0000-0000-000000000001'), true);
select test.chk('raw token is not stored (only its hash)', not exists(select 1 from invites where token_hash = current_setting('test.tok')) and length(current_setting('test.tok')) >= 60);
select set_config('test.tok2', create_invite('someone.else@acme.test','client','aaaaaaaa-0000-0000-0000-000000000001'), true);
select set_config('test.tok3', create_invite('new@acme.test','client','bbbbbbbb-0000-0000-0000-000000000002'), true);
select set_config('test.tokx', create_invite('new@acme.test','client','aaaaaaaa-0000-0000-0000-000000000001'), true);
-- make tokx expired
reset role; update invites set expires_at = now() - interval '1 day' where token_hash = encode(sha256(convert_to(current_setting('test.tokx'),'utf8')),'hex');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000e2',true);
select test.denied('invite for a different email cannot be used', format($$select accept_invite(%L)$$, current_setting('test.tok2')));
select test.denied('expired invite cannot be used', format($$select accept_invite(%L)$$, current_setting('test.tokx')));
select test.allowed('matching email accepts a valid invite', format($$select accept_invite(%L)$$, current_setting('test.tok')));
select test.chk('profile is now a client of Acme', (select role='client' and client_id='aaaaaaaa-0000-0000-0000-000000000001' from profiles where id=auth.uid()));
select test.denied('same invite cannot be used twice', format($$select accept_invite(%L)$$, current_setting('test.tok')));
select test.denied('after joining Acme, cannot use an invite to Beta', format($$select accept_invite(%L)$$, current_setting('test.tok3')));
select test.chk('new client sees Acme data', (select count(*) from requests) >= 2);
rollback;
begin; set local role authenticated; select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-0000000000a1',true);
select test.denied('admins cannot be downgraded by accepting an invite', $$select accept_invite('anything')$$);
rollback;

\echo ===== SERVICE ROLE (Stripe webhook path)
begin; set local role service_role;
select test.allowed('webhook can write billing fields', $$update clients set subscription_status='active', stripe_subscription_id='sub_1' where name='Unpaid Co'$$);
select test.allowed('webhook can record an event once', $$insert into stripe_events(id,type) values ('evt_2','invoice.paid')$$);
select test.denied('same event id cannot be recorded twice', $$insert into stripe_events(id,type) values ('evt_2','invoice.paid')$$);
select test.allowed('webhook can write invoices', $$insert into invoices(id,client_id,amount_paid) values ('in_c','cccccccc-0000-0000-0000-000000000003',300)$$);
rollback;
