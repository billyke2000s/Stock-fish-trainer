#pragma once

#include <string>

struct LocalModel;
LocalModel *load_model(const char *path);
void free_model(LocalModel *model);
std::string generate_taunt(LocalModel *model, const std::string &prompt);
