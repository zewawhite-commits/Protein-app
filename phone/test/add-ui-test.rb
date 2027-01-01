# Adds the UI test to a throwaway copy of the Xcode project (the real one stays without it).
require 'xcodeproj'
project = Xcodeproj::Project.open('phone/ios/App/App.xcodeproj')
app = project.targets.find { |t| t.name == 'App' }
test = project.new_target(:ui_test_bundle, 'AppUITests', :ios, '16.0')
test.add_dependency(app)
test.add_file_references([project.main_group.new_group('AppUITests').new_file(File.expand_path('phone/test/AppUITests.swift'))])
test.build_configurations.each do |c|
  c.build_settings.merge!('TEST_TARGET_NAME' => 'App', 'IPHONEOS_DEPLOYMENT_TARGET' => '17.0', 'PRODUCT_NAME' => '$(TARGET_NAME)', 'PRODUCT_BUNDLE_IDENTIFIER' => 'com.nutivili.app.uitests', 'GENERATE_INFOPLIST_FILE' => 'YES', 'SWIFT_VERSION' => '5.0', 'CODE_SIGNING_ALLOWED' => 'NO')
end
project.save
scheme = Xcodeproj::XCScheme.new
scheme.add_build_target(app)
scheme.add_test_target(test)
scheme.set_launch_target(app)
scheme.save_as(project.path, 'AppWithTests', true)
