app_title = "XIII Retail"
app_description = "Retail industry pack for XIII Platform"
app_icon = "octicon cart"
app_color = "green"
app_published = False
app_publisher = "XIII Platform"
required_apps = ["frappe", "xiii_core"]

after_install = "xiii_retail.install.after_install"
after_migrate = "xiii_retail.install.after_migrate"

doctype_js = {}
doctype_list_js = {}
doctype_class = {}
override_doctype_class = {}
override_whitelisted_methods = {}
fixtures = []
permission_query_conditions = {}
has_permission = {}
