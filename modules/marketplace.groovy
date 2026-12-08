Boolean checkModule(List<String> code) {
    code.any { (modules as Map).containsKey(it) }
}