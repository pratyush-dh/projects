"""Field categories shared by the extract and the build."""
CATS = [  # (id, table, label, description, fields)  -- fields that are null by design (conditional codes, regional extras, saplings) are excluded
 ("tree_height", "tree", "Tree height", "Total height (HT) and height method code (HTCD)", ["HT", "HTCD"]),
 ("tree_diam", "tree", "Tree diameter", "DBH, diameter measurement point, diameter check", ["DIA", "DIAHTCD", "DIACHECK"]),
 ("tree_crown", "tree", "Crown", "Crown ratio and crown class", ["CR", "CCLCD"]),
 ("tree_biomass", "tree", "Biomass and carbon", "Aboveground and belowground dry biomass and carbon", ["DRYBIO_AG", "DRYBIO_BG", "CARBON_AG", "CARBON_BG"]),
 ("tree_class", "tree", "Species and class", "Species, species group, tree class, expansion factor, condition link", ["SPCD", "SPGRPCD", "TREECLCD", "TPA_UNADJ", "CONDID"]),
 ("cond_site", "cond", "Site productivity", "Site index, base age, site species, site class (part of the nulls are structural: woodland, non-stocked)", ["SICOND", "SIBASE", "SISP", "SITECLCD"]),
 ("cond_stand", "cond", "Stand structure", "Stand age, size class, origin, density, stocking", ["STDAGE", "FLDAGE", "STDSZCD", "FLDSZCD", "STDORGCD", "BALIVE", "GSSTKCD", "ALSTKCD", "GSSTK", "ALSTK", "MAPDEN"]),
 ("cond_type", "cond", "Forest type", "Forest type, field type, calculated type", ["FORTYPCD", "FLDTYPCD", "FORTYPCDCALC"]),
 ("cond_dist", "cond", "Disturbance and treatment", "First disturbance and first treatment codes", ["DSTRBCD1", "TRTCD1"]),
 ("cond_phys", "cond", "Terrain and ownership", "Slope, aspect, physiographic class, ownership, reserved status", ["SLOPE", "ASPECT", "PHYSCLCD", "OWNCD", "OWNGRPCD", "RESERVCD"]),
 ("cond_carbon", "cond", "Non-tree carbon", "Down dead wood, litter, soil organic, understory carbon", ["CARBON_DOWN_DEAD", "CARBON_LITTER", "CARBON_SOIL_ORG", "CARBON_UNDERSTORY_AG", "CARBON_UNDERSTORY_BG"]),
 ("plot_design", "plot", "Plot design and timing", "Measurement date, elevation, design, kind, sampling method, panel, microplot location, intensity", ["MEASYEAR", "MEASMON", "MEASDAY", "ELEV", "DESIGNCD", "KINDCD", "SAMP_METHOD_CD", "P2PANEL", "MICROPLOT_LOC", "SUBP_EXAMINE_CD", "INTENSITY"]),
]
