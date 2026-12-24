app_title = "XIII Core"
app_description = "Core tenancy, identity, access, settings, and audit foundation for XIII Platform"
app_icon = "octicon shield"
app_color = "blue"
app_published = False
app_publisher = "XIII Platform"
required_apps = ["frappe"]

after_install = "xiii_core.install.after_install"
after_migrate = "xiii_core.install.after_migrate"

doctype_js = {}
doctype_list_js = {}
doctype_class = {}

override_doctype_class = {}
override_whitelisted_methods = {}

fixtures = []
exclude_from_hooks = []

permission_query_conditions = {}
has_permission = {}
